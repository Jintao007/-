# 游伴 · AI 游戏助手

游伴是一个可置顶的中文桌面助手。告诉它你在玩什么、遇到了什么问题，然后选择「轻提示」「下一步」或「完整攻略」。也可以手动附一张截图，让视觉模型结合当前画面给建议。

## 第一次使用

1. 在本机安装并启动 [Ollama](https://ollama.com/download/windows)。
2. 在终端运行 `ollama pull qwen2.5vl:3b` 下载支持文字和截图的模型。如果只问文字问题，也可以使用 `ollama pull qwen2.5:3b`。
3. 使用 Windows 可执行版时，双击 `GameCompanion.exe`。从源码运行时，安装带 Tk 的 Python 3.10 或更高版本，在本目录执行 `python game_assistant.py`。源码运行仅使用 Python 标准库。
4. 点击「刷新」，选中刚下载的模型，填写游戏名。输入问题后按 Ctrl+Enter，也可以点击「发送」。

例如，在游戏名中填入「星露谷物语」，选择「下一步」，问「第一年春天第 3 天，正在下雨，体力充足，我今天可以做什么？」。继续追问时，可以补上版本、进度或已有道具。

## 截图与对话

- 点击「添加截图」选择一张 PNG 或 JPEG 图片，最大 8 MB。只附图也能发送。「移除截图」可撤下待发图片。
- 截图随本条提问交给模型。后续追问会携带最近六轮文字记录，如需重新辨认画面细节，请再附图。
- 每段对话对应一个游戏。「新对话」清空当前窗口的对话和附件，并可更换游戏。关闭程序后会话结束。
- 应用连接本机的 `127.0.0.1:11434`。想让推理留在本机，请选择已下载的本地模型。
- 连接失败时，请确认 Ollama 正在运行。模型列表为空时，先完成模型下载。发送失败会保留本次输入和附件，可重新发送。

## 打包 Windows 程序

在 Windows 上进入源码目录后运行：

```powershell
python -m pip install pyinstaller
python -m PyInstaller --onefile --windowed --name GameCompanion game_assistant.py
```

可执行文件位于 `dist/GameCompanion.exe`。模型和 Ollama 服务需单独安装。

模型资料可参阅 [Qwen2.5-VL](https://ollama.com/library/qwen2.5vl:3b) 和 [Qwen2.5](https://ollama.com/library/qwen2.5:3b)。
