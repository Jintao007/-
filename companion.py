"""Local Ollama client for the Chinese game companion."""

import base64
import json
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import ProxyHandler, Request, build_opener


API = "http://127.0.0.1:11434"
HINT_LEVELS = {
    "轻提示": "只给一个小线索，不揭示谜底、剧情或完整解法。等待玩家追问。",
    "下一步": "先给一项现在就能执行的操作，再用一句话解释。避开后续剧情。",
    "完整攻略": "可以揭示与问题相关的解法。按操作顺序说明，并标明必要前提。",
}
MAX_IMAGE_BYTES = 8 * 1024 * 1024


class CompanionError(Exception):
    pass


def api_request(route, payload=None, timeout=120):
    body = None if payload is None else json.dumps(payload).encode("utf-8")
    request = Request(API + route, data=body, headers={"Content-Type": "application/json"})
    try:
        # Requests carrying game screenshots should go directly to the local service.
        with build_opener(ProxyHandler({})).open(request, timeout=timeout) as response:
            result = json.load(response)
    except HTTPError as error:
        detail = error.read(2048).decode("utf-8", errors="replace")
        try:
            parsed = json.loads(detail)
            if isinstance(parsed, dict):
                detail = str(parsed.get("error", detail))
        except ValueError:
            pass
        hint = "请检查模型名称，或先用 ollama pull 下载该模型。" if error.code == 404 else "如附带截图，请确认模型支持图片，并检查本机可用内存。"
        raise CompanionError(f"Ollama 返回 {error.code}。{hint}\n{detail[:300]}") from error
    except (TimeoutError, URLError, OSError) as error:
        raise CompanionError("本机 Ollama 连接失败或响应超时。请启动 Ollama，待模型就绪后重试。") from error
    except (ValueError, UnicodeError) as error:
        raise CompanionError("Ollama 返回了无法读取的数据，请重试。") from error
    if not isinstance(result, dict) or result.get("error"):
        raise CompanionError("Ollama 返回异常：" + str(result)[:250])
    return result


def list_models():
    models = api_request("/api/tags", timeout=5).get("models")
    if not isinstance(models, list):
        raise CompanionError("无法读取本机模型列表。")
    return [item["name"] for item in models if isinstance(item, dict) and isinstance(item.get("name"), str)]


def read_image(filename):
    path = Path(filename)
    try:
        with path.open("rb") as stream:
            data = stream.read(MAX_IMAGE_BYTES + 1)
    except OSError as error:
        raise CompanionError("无法打开截图，请重新选择文件。") from error
    if len(data) > MAX_IMAGE_BYTES:
        raise CompanionError("截图超过 8 MB，请缩小后再添加。")
    if not data.startswith((b"\x89PNG\r\n\x1a\n", b"\xff\xd8\xff")):
        raise CompanionError("请选择 PNG 或 JPEG 截图。")
    return base64.b64encode(data).decode("ascii")


def ask(model, game, level, history, question, image=None):
    instruction = (
        f"你是中文游戏助手。玩家正在玩《{game}》。{HINT_LEVELS[level]} "
        "用简明中文回答。结合最近的对话和玩家提供的截图。"
        "画面无法辨认或缺乏关键信息时，提出一个具体问题。区分已知事实与推测。"
    )
    turn = {"role": "user", "content": question}
    if image:
        turn["images"] = [image]
    messages = [{"role": "system", "content": instruction}, *history[-12:], turn]
    result = api_request("/api/chat", {"model": model, "messages": messages, "stream": False})
    message = result.get("message")
    answer = message.get("content") if isinstance(message, dict) else None
    if not isinstance(answer, str) or not answer.strip():
        raise CompanionError("模型未返回回答。请重新发送，或更换模型。")
    return answer.strip()
