"""Launch the local game companion with Python 3.10 or later."""

import queue
import threading
import tkinter as tk
from pathlib import Path
from tkinter import filedialog, ttk
from tkinter.scrolledtext import ScrolledText

from companion import CompanionError, HINT_LEVELS, ask, list_models, read_image


BG = "#152026"
PANEL = "#203039"
INK = "#f1f5f2"
MUTED = "#bdccc9"
MINT = "#8be5be"
FONT = "Microsoft YaHei UI"


class GameAssistant:
    def __init__(self, root):
        self.root = root
        root.title("TacticPulse · AI 游戏助手")
        root.geometry("720x760")
        root.minsize(550, 590)
        root.configure(bg=BG, padx=20, pady=16)
        root.columnconfigure(0, weight=1)
        root.rowconfigure(3, weight=1)

        self.events = queue.Queue()
        self.session = 0
        self.busy = False
        self.history = []
        self.image = None
        self.game = tk.StringVar()
        self.level = tk.StringVar(value="下一步")
        self.model = tk.StringVar()
        self.pinned = tk.BooleanVar()
        self.status = tk.StringVar(value="正在查找本机模型…")
        self.image_label = tk.StringVar(value="添加截图")

        style = ttk.Style(root)
        style.theme_use("clam")
        style.configure(".", font=(FONT, 10))
        style.configure("TFrame", background=BG)
        style.configure("TLabel", background=BG, foreground=MUTED)
        style.configure("Title.TLabel", foreground=INK, font=(FONT, 20, "bold"))
        style.configure("TButton", padding=(9, 5), background=PANEL, foreground=INK)
        style.map("TButton", background=[("active", "#3c545c")])
        style.configure("Send.TButton", background=MINT, foreground=BG, padding=(16, 6))
        style.map("Send.TButton", background=[("disabled", "#687f79"), ("active", "#aff2d4")])
        style.configure("TCheckbutton", background=BG, foreground=MUTED)
        style.map("TCheckbutton", background=[("active", BG)])

        top = ttk.Frame(root)
        top.grid(row=0, sticky="ew", pady=(0, 12))
        ttk.Label(top, text="TacticPulse", style="Title.TLabel").pack(side="left")
        ttk.Button(top, text="新对话", command=self.new_session).pack(side="right")
        ttk.Checkbutton(top, text="窗口置顶", variable=self.pinned,
                        command=lambda: root.attributes("-topmost", self.pinned.get())).pack(side="right", padx=8)

        fields = ttk.Frame(root)
        fields.grid(row=1, sticky="ew")
        fields.columnconfigure(0, weight=1)
        ttk.Label(fields, text="正在玩的游戏").grid(row=0, column=0, sticky="w")
        ttk.Label(fields, text="提示程度").grid(row=0, column=1, sticky="w")
        self.game_entry = ttk.Entry(fields, textvariable=self.game)
        self.game_entry.grid(row=1, column=0, sticky="ew", padx=(0, 8))
        ttk.Combobox(fields, state="readonly", textvariable=self.level, values=list(HINT_LEVELS),
                     width=12).grid(row=1, column=1, sticky="ew")

        models = ttk.Frame(root)
        models.grid(row=2, sticky="ew", pady=10)
        models.columnconfigure(1, weight=1)
        ttk.Label(models, text="Ollama 模型").grid(row=0, column=0, padx=(0, 8))
        self.model_box = ttk.Combobox(models, textvariable=self.model)
        self.model_box.grid(row=0, column=1, sticky="ew")
        self.refresh_button = ttk.Button(models, text="刷新", command=self.refresh_models)
        self.refresh_button.grid(row=0, column=2, padx=(8, 0))

        self.chat = ScrolledText(root, wrap="char", bg=PANEL, fg=INK, font=(FONT, 11),
                                 relief="flat", padx=14, pady=10, height=8, state="disabled")
        self.chat.grid(row=3, sticky="nsew")
        self.chat.tag_configure("speaker", font=(FONT, 10, "bold"), foreground=MINT, spacing1=8)
        self.chat.tag_configure("body", spacing3=8)
        self.welcome()
        self.status_label = ttk.Label(root, textvariable=self.status, wraplength=560)
        self.status_label.grid(row=4, sticky="ew", pady=(8, 4))
        self.question = tk.Text(root, height=3, wrap="char", bg=PANEL, fg=INK,
                                insertbackground=MINT, font=(FONT, 11), relief="flat", padx=10, pady=6)
        self.question.grid(row=5, sticky="ew")
        self.question.bind("<Control-Return>", self.send)
        actions = ttk.Frame(root)
        actions.grid(row=6, sticky="ew", pady=(8, 0))
        self.attach = ttk.Button(actions, textvariable=self.image_label, command=self.choose_image)
        self.attach.pack(side="left")
        self.send_button = ttk.Button(actions, text="发送  Ctrl+Enter", style="Send.TButton", command=self.send)
        self.send_button.pack(side="right")
        self.game_entry.focus_set()
        self.refresh_models()
        root.after(100, self.poll)

    def welcome(self):
        self.append("开始对话", "填写游戏名，再描述你卡住的地方。例如：“星露谷物语第一年春天，我只有 500 金，今天先做什么？”")

    def append(self, author, message):
        self.chat.configure(state="normal")
        self.chat.insert("end", author + "\n", "speaker")
        self.chat.insert("end", message + "\n", "body")
        self.chat.configure(state="disabled")
        self.chat.see("end")

    def run_worker(self, event, function, *args):
        session = self.session

        def worker():
            try:
                value = function(*args)
                self.events.put((event, session, value, None))
            except CompanionError as error:
                self.events.put((event, session, None, str(error)))
            except Exception as error:
                self.events.put((event, session, None, f"请求失败：{error}"))

        threading.Thread(target=worker, daemon=True).start()

    def refresh_models(self):
        self.refresh_button.state(["disabled"])
        self.status.set("正在查找本机模型…")
        self.run_worker("models", list_models)

    def choose_image(self):
        if self.image:
            self.image = None
            self.image_label.set("添加截图")
            self.status.set("截图已移除。")
            return
        name = filedialog.askopenfilename(parent=self.root, title="选择游戏截图",
                                          filetypes=[("游戏截图", "*.png *.jpg *.jpeg")])
        if name:
            try:
                self.image = read_image(name)
            except CompanionError as error:
                self.status.set(str(error))
                return
            self.image_label.set("移除截图")
            self.status.set(f"已附上 {Path(name).name}。请选用支持视觉的模型。")

    def set_busy(self, busy):
        self.busy = busy
        state = "disabled" if busy else "normal"
        for widget in (self.attach, self.send_button, self.question, self.model_box):
            widget.configure(state=state)
        self.game_entry.configure(state="disabled" if busy or self.history else "normal")

    def send(self, event=None):
        if self.busy:
            return "break"
        question = self.question.get("1.0", "end-1c").strip()
        if not self.game.get().strip():
            self.status.set("先填入正在玩的游戏名。")
            self.game_entry.focus_set()
        elif not self.model.get().strip():
            self.status.set("请启动 Ollama 并下载模型，再点击「刷新」。例如：ollama pull qwen2.5:3b")
        elif not question and not self.image:
            self.status.set("请写下问题，或添加游戏截图。")
            self.question.focus_set()
        else:
            self.pending = question or "请看截图，给我当前局面的提示。"
            self.set_busy(True)
            self.status.set("模型正在分析，首次加载可能需要一些时间…")
            self.run_worker("answer", ask, self.model.get().strip(), self.game.get().strip(),
                            self.level.get(), list(self.history), self.pending, self.image)
        return "break"

    def poll(self):
        while not self.events.empty():
            event, session, value, error = self.events.get()
            if event == "models":
                self.refresh_button.state(["!disabled"])
                if value is not None:
                    self.model_box.configure(values=value)
                    if value and not self.model.get():
                        self.model.set(value[0])
                if not self.busy:
                    self.status.set(error or ("本机模型已就绪。" if value else "尚无模型。请运行 ollama pull qwen2.5:3b，再点击「刷新」。"))
            elif session == self.session:
                if error:
                    self.status.set(error)
                else:
                    question = self.pending
                    self.append("你" + (" · 已附截图" if self.image else ""), question)
                    self.append("TacticPulse", value)
                    # Keep only text for follow-ups; screenshot bytes belong to this turn.
                    self.history.extend([{"role": "user", "content": question},
                                         {"role": "assistant", "content": value}])
                    self.history = self.history[-12:]
                    self.image = None
                    self.image_label.set("添加截图")
                    self.status.set("可以继续追问。要重新查看截图细节，请再附一次图。")
                self.set_busy(False)
                if not error:
                    self.question.delete("1.0", "end")
                self.question.focus_set()
        self.root.after(100, self.poll)

    def new_session(self):
        self.session += 1
        self.history.clear()
        self.image = None
        self.image_label.set("添加截图")
        self.set_busy(False)
        self.game.set("")
        self.question.delete("1.0", "end")
        self.chat.configure(state="normal")
        self.chat.delete("1.0", "end")
        self.chat.configure(state="disabled")
        self.welcome()
        self.status.set("新对话已就绪。")
        self.game_entry.focus_set()


if __name__ == "__main__":
    window = tk.Tk()
    GameAssistant(window)
    window.mainloop()
