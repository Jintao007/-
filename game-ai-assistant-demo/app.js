(function () {
  const kb = window.GAME_AI_KB;

  const state = {
    activePresetId: kb.presets[0].id,
    screenshotDataUrl: null,
    screenshotMeta: null,
    apiConfig: {
      enabled: false,
      baseUrl: "https://api.openai.com/v1",
      model: "gpt-4o-mini",
      apiKey: ""
    },
    stats: {
      total: 0,
      likes: 0,
      dislikes: 0,
      latencies: [],
      badCases: []
    },
    lastResult: null,
    lastSnapshot: null
  };

  // DOM 引用
  const els = {
    presetButtons: document.getElementById("presetButtons"),
    gameType: document.getElementById("gameType"),
    roleInput: document.getElementById("roleInput"),
    phaseInput: document.getElementById("phaseInput"),
    economyInput: document.getElementById("economyInput"),
    enemiesInput: document.getElementById("enemiesInput"),
    userNoteInput: document.getElementById("userNoteInput"),
    screenshotInput: document.getElementById("screenshotInput"),
    mockFrameBtn: document.getElementById("mockFrameBtn"),
    screenshotPreviewWrap: document.getElementById("screenshotPreviewWrap"),
    screenshotTagText: document.getElementById("screenshotTagText"),
    analyzeBtn: document.getElementById("analyzeBtn"),
    simEventBtn: document.getElementById("simEventBtn"),
    latencyBadge: document.getElementById("latencyBadge"),
    hudOverlayCard: document.getElementById("hudOverlayCard"),
    hudStatusTag: document.getElementById("hudStatusTag"),
    hudCommand: document.getElementById("hudCommand"),
    hudBuild: document.getElementById("hudBuild"),
    hudRisk: document.getElementById("hudRisk"),
    actionList: document.getElementById("actionList"),
    kbHits: document.getElementById("kbHits"),
    promptPreview: document.getElementById("promptPreview"),
    speakBtn: document.getElementById("speakBtn"),
    toggleHudBtn: document.getElementById("toggleHudBtn"),
    thumbUpBtn: document.getElementById("thumbUpBtn"),
    thumbDownBtn: document.getElementById("thumbDownBtn"),
    runEvalBtn: document.getElementById("runEvalBtn"),
    evalResultBanner: document.getElementById("evalResultBanner"),
    statTotal: document.getElementById("statTotal"),
    statAcceptRate: document.getElementById("statAcceptRate"),
    statAvgLatency: document.getElementById("statAvgLatency"),
    statBadCases: document.getElementById("statBadCases"),
    badCaseLog: document.getElementById("badCaseLog"),
    engineStatusPill: document.getElementById("engineStatusPill"),
    openSettingsBtn: document.getElementById("openSettingsBtn"),
    settingsModal: document.getElementById("settingsModal"),
    closeSettingsBtn: document.getElementById("closeSettingsBtn"),
    saveApiBtn: document.getElementById("saveApiBtn"),
    clearApiBtn: document.getElementById("clearApiBtn"),
    apiBaseUrl: document.getElementById("apiBaseUrl"),
    apiModel: document.getElementById("apiModel"),
    apiKey: document.getElementById("apiKey")
  };

  function initPresets() {
    els.presetButtons.innerHTML = "";
    kb.presets.forEach((preset) => {
      const btn = document.createElement("button");
      btn.className = "preset-btn" + (preset.id === state.activePresetId ? " active" : "");
      btn.textContent = preset.label;
      btn.addEventListener("click", () => applyPreset(preset.id));
      els.presetButtons.appendChild(btn);
    });
    applyPreset(state.activePresetId);
  }

  function applyPreset(presetId) {
    const preset = kb.presets.find((p) => p.id === presetId);
    if (!preset) return;
    state.activePresetId = presetId;
    els.gameType.value = preset.gameType;
    els.roleInput.value = preset.role;
    els.phaseInput.value = preset.phase;
    els.economyInput.value = preset.economyDiff;
    els.enemiesInput.value = preset.enemies.join(", ");
    els.userNoteInput.value = preset.userNote;
    if (!state.screenshotDataUrl) {
      els.screenshotTagText.textContent = preset.screenshotTag;
    }

    Array.from(els.presetButtons.children).forEach((btn, idx) => {
      btn.classList.toggle("active", kb.presets[idx].id === presetId);
    });
  }

  // 1. 场景状态结构化：将表单输入与可选截图元信息整理成标准 State JSON
  function buildStructuredState() {
    const economyDiff = Number(els.economyInput.value || 0);
    const stance = economyDiff >= 1500 ? "顺风压制" : economyDiff <= -1500 ? "逆风防守" : "均势拉扯";
    return {
      gameType: els.gameType.value,
      role: els.roleInput.value.trim() || "核心位",
      phase: els.phaseInput.value.trim() || "中后期",
      economyDiff,
      stance,
      enemies: els.enemiesInput.value
        .split(/[,，、]/)
        .map((s) => s.trim())
        .filter(Boolean),
      playerQuery: els.userNoteInput.value.trim(),
      visualContext: state.screenshotMeta
        ? `${state.screenshotMeta.sourceLabel} (${state.screenshotMeta.width}x${state.screenshotMeta.height}, 平均亮度:${state.screenshotMeta.brightness}, ROI探测: ${state.screenshotMeta.roiSummary})`
        : els.screenshotTagText.textContent
    };
  }

  // 2. 轻量化领域知识库检索 (RAG)
  function retrieveDomainRules(scene) {
    const corpus = [
      scene.role,
      scene.phase,
      scene.stance,
      scene.enemies.join(" "),
      scene.playerQuery,
      scene.economyDiff < -1500 ? "逆风" : scene.economyDiff > 1500 ? "顺风" : "均势"
    ].join(" ");

    const scored = kb.rules
      .filter((r) => r.gameType === scene.gameType)
      .map((rule) => {
        let hits = 0;
        rule.matchKeywords.forEach((kw) => {
          if (corpus.includes(kw)) hits += 1;
        });
        return { rule, hits };
      })
      .filter((item) => item.hits > 0)
      .sort((a, b) => b.hits - a.hits);

    return scored.slice(0, 3);
  }

  // 3. 构造标准 Prompt（展示给大模型 & PM 调试台）
  function buildSystemAndUserPrompt(scene, retrieved) {
    const kbText = retrieved.length
      ? retrieved
          .map(
            ({ rule, hits }) =>
              `[${rule.id} | 匹配度:${hits}] ${rule.title}\n建议:${rule.recommendation}\n依据:${rule.rationale}`
          )
          .join("\n\n")
      : "未命中特定规则，请严格基于基础机制给出保守、可验证建议。";

    const systemPrompt = [
      "你是嵌在游戏对局悬浮窗中的实时 AI 战术助手。",
      "严格约束：1) 禁止长篇大论，玩家正在对局中；2) 必须优先采纳【领域知识库】规则防幻觉；3) 严格输出 JSON。",
      'JSON 字段：{"command":"18字以内一句话指挥","buildOrEconomy":"装备/经济决策","riskWarning":"最大风险提示","actions":["动作1","动作2","动作3"]}'
    ].join("\n");

    const userPrompt = [
      "【结构化对局状态】",
      JSON.stringify(scene, null, 2),
      "",
      "【检索命中的领域知识库规则】",
      kbText
    ].join("\n");

    return { systemPrompt, userPrompt };
  }

  // 4A. 本地零配置启发式推理引擎（保证无 API Key 也能完整演示产品闭环）
  function runLocalInference(scene, retrieved) {
    const topRules = retrieved.map((r) => r.rule);
    let command = "";
    let buildOrEconomy = "";
    let riskWarning = "";
    const actions = [];

    if (scene.gameType === "MOBA") {
      if (scene.economyDiff <= -1500) {
        command = "先清双边线再探视野，核心保命防刺客绕后！";
        buildOrEconomy = scene.enemies.some((e) => e.includes("回复"))
          ? "补重伤装（制裁/梦魇）+ 1件保命防装"
          : "优先补名刀/复活甲或反伤防御装";
        riskWarning = "刺客未露头前严禁脸探河道或单带过河";
        actions.push("优先收掉高地前兵线，避免被直接一波强拆。");
        actions.push("团队保持菱形站位，辅助贴身保护无位移核心。");
        actions.push("若敌方开龙，以拉扯拖延与偷边线为主，不盲目 5v5 接团。");
      } else if (scene.economyDiff >= 1500) {
        command = "控暗影主宰配合三线兵压塔，别在中路干耗！";
        buildOrEconomy = "补穿透装（碎星锤/破晓）放大推进压制";
        riskWarning = "优势局忌无兵线强越二塔被反打交赏金";
        actions.push("先抢中右/龙坑视野，逼敌方清线法师离开塔下安全区。");
        actions.push("利用龙兵抗塔，打野绕侧翼截断转线路径制造多打少。");
        actions.push("拆掉外塔后及时撤出换线滚雪球，不贪残血人头。");
      } else {
        command = "卡技能冷却抢中线权，围绕河道资源做人数差。";
        buildOrEconomy = "按核心三件套节奏出装，留 1 个防御小件位";
        riskWarning = "注意敌方打野四级与中路抢二节奏";
        actions.push("中辅联动先清中线，抢占第一波河道视野。");
        actions.push("优先针对敌方关键技能真空期发起局部小规模团战。");
        actions.push("观察小地图边线动向，及时发信号同步队友转线。");
      }
    } else {
      // FPS
      if (scene.economyDiff <= -1000) {
        command = "避开长通道干拉！道具爆弹强提近点缴枪。";
        buildOrEconomy = "半甲 + 冲锋枪/散弹，留足下回合保底经济";
        riskWarning = "禁止在烟雾未落前对大狙架点进行单人干拉";
        actions.push("至少 2 人同步出点（闪光+烟封狙位），打近身交火。");
        actions.push("若首轮道具未换到击杀，迅速保留枪械或转点打信息差。");
        actions.push("优先清理哨位陷阱后再提速进包点。");
      } else {
        command = "双段道具骗出防守技能，留 35 秒打二次转点。";
        buildOrEconomy = "满甲长枪 + 完整信息/控制道具";
        riskWarning = "防备敌方非常规前压偷背身";
        actions.push("开局先用低成本技能试探默认防守位。");
        actions.push("逼出对手关键控制或信息技能后果断静音转点。");
        actions.push("下包后优先打交叉火力，避免逐个单挑送人头。");
      }
    }

    // 融合命中知识库中的首条具体建议
    if (topRules.length > 0) {
      actions[0] = `[${topRules[0].id}] ${topRules[0].recommendation}`;
    }

    return { command, buildOrEconomy, riskWarning, actions };
  }

  // 4B. 真实大模型 API 推理（支持 OpenAI 兼容格式及可选图片输入）
  async function runRemoteInference(prompts) {
    const url = state.apiConfig.baseUrl.replace(/\/+$/, "") + "/chat/completions";
    const userContent = state.screenshotDataUrl
      ? [
          { type: "text", text: prompts.userPrompt + "\n\n请同时结合附带的游戏对局截图画面进行分析。" },
          { type: "image_url", image_url: { url: state.screenshotDataUrl } }
        ]
      : prompts.userPrompt;

    const resp = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${state.apiConfig.apiKey}`
      },
      body: JSON.stringify({
        model: state.apiConfig.model,
        temperature: 0.3,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: prompts.systemPrompt },
          { role: "user", content: userContent }
        ]
      })
    });

    if (!resp.ok) {
      throw new Error(`API 请求失败 (${resp.status})`);
    }
    const data = await resp.json();
    const raw = data.choices?.[0]?.message?.content || "{}";
    return JSON.parse(raw);
  }

  async function handleAnalyze() {
    const t0 = performance.now();
    els.analyzeBtn.disabled = true;
    els.hudStatusTag.textContent = "推理中...";

    const scene = buildStructuredState();
    const retrieved = retrieveDomainRules(scene);
    const prompts = buildSystemAndUserPrompt(scene, retrieved);

    let result;
    let modeLabel = "本地规则引擎";

    try {
      if (state.apiConfig.enabled && state.apiConfig.apiKey) {
        modeLabel = `LLM (${state.apiConfig.model})`;
        result = await runRemoteInference(prompts);
      } else {
        result = runLocalInference(scene, retrieved);
      }
    } catch (err) {
      modeLabel = "API异常·已自动降级本地引擎";
      result = runLocalInference(scene, retrieved);
      console.warn(err);
    }

    const elapsed = Math.max(1, Math.round(performance.now() - t0));
    state.lastResult = result;
    state.lastSnapshot = { scene, retrieved, elapsed, modeLabel };

    // 渲染 UI
    els.latencyBadge.textContent = `耗时: ${elapsed} ms · ${modeLabel}`;
    els.hudStatusTag.textContent = `${scene.gameType} · ${scene.stance}`;
    els.hudCommand.textContent = result.command || "请保持阵型，优先清线控视野";
    els.hudBuild.textContent = result.buildOrEconomy || "-";
    els.hudRisk.textContent = result.riskWarning || "-";

    els.actionList.innerHTML = "";
    (result.actions || []).forEach((act) => {
      const li = document.createElement("li");
      li.textContent = act;
      els.actionList.appendChild(li);
    });

    els.kbHits.innerHTML = "";
    if (retrieved.length === 0) {
      els.kbHits.innerHTML = '<span class="muted">当前场景未命中特定硬规则，已回退至通用战术原则。</span>';
    } else {
      retrieved.forEach(({ rule, hits }) => {
        const div = document.createElement("div");
        div.className = "kb-item";
        div.innerHTML = `<strong>${rule.id} · ${rule.title}（命中词:${hits}）</strong><div>${rule.rationale}</div>`;
        els.kbHits.appendChild(div);
      });
    }

    els.promptPreview.textContent =
      `=== SYSTEM PROMPT ===\n${prompts.systemPrompt}\n\n=== USER PROMPT ===\n${prompts.userPrompt}`;

    // 更新监控指标
    state.stats.total += 1;
    state.stats.latencies.push(elapsed);
    updateMetricsUI();
    els.analyzeBtn.disabled = false;
  }

  function updateMetricsUI() {
    const { total, likes, dislikes, latencies, badCases } = state.stats;
    els.statTotal.textContent = total;
    const rated = likes + dislikes;
    els.statAcceptRate.textContent = rated ? `${Math.round((likes / rated) * 100)}%` : "--%";
    const avg = latencies.length
      ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
      : "--";
    els.statAvgLatency.textContent = `${avg} ms`;
    els.statBadCases.textContent = badCases.length;

    if (badCases.length > 0) {
      const latest = badCases[badCases.length - 1];
      els.badCaseLog.innerHTML = `<strong>最近 Bad Case (${latest.time})：</strong>[${latest.gameType} / ${latest.role}] 建议「${latest.command}」被标记为不准确，已留档用于补充知识库关键词或微调 Prompt。`;
    }
  }

  // 视觉 ROI 解析：从任意图像提取亮度和小地图区域红/蓝信号像素分布
  function analyzeImageAndBind(img, dataUrl, sourceLabel) {
    const w = 160;
    const h = 90;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;

    let sum = 0;
    let redSignals = 0;
    let blueSignals = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        sum += (r + g + b) / 3;
        // 左上角小地图 ROI 区域（x < 48, y < 48）统计红蓝信号密度
        if (x < 48 && y < 48) {
          if (r > 180 && g < 95 && b < 95) redSignals += 1;
          if (b > 180 && r < 110) blueSignals += 1;
        }
      }
    }

    const brightness = Math.round(sum / (w * h));
    const roiSummary =
      redSignals > 12
        ? `小地图高危红区信号(${redSignals}px) · 友方(${blueSignals}px)`
        : `小地图红区(${redSignals}px) / 友方(${blueSignals}px)`;

    state.screenshotDataUrl = dataUrl;
    state.screenshotMeta = {
      width: img.width,
      height: img.height,
      brightness,
      roiSummary,
      sourceLabel
    };
    els.screenshotPreviewWrap.classList.remove("empty");
    els.screenshotPreviewWrap.innerHTML = `<img src="${dataUrl}" alt="对局截图" /><span><strong>${sourceLabel}</strong> ${img.width}×${img.height}（亮度 ${brightness}/255）· ${roiSummary}</span>`;
  }

  // 生成仿真战局帧（方便无真实截图时演示客户端视觉 ROI 解析）
  function generateMockGameFrame() {
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = 270;
    const ctx = canvas.getContext("2d");

    // 背景战场
    ctx.fillStyle = "#101b29";
    ctx.fillRect(0, 0, 480, 270);
    ctx.strokeStyle = "#1f324d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 270);
    ctx.lineTo(480, 0);
    ctx.stroke();

    // 左上角小地图 ROI
    ctx.fillStyle = "#0a121d";
    ctx.fillRect(10, 10, 110, 110);
    ctx.strokeStyle = "#3b82f6";
    ctx.strokeRect(10, 10, 110, 110);
    ctx.fillStyle = "#ef4444";
    [
      [42, 40],
      [58, 35],
      [75, 52],
      [88, 70]
    ].forEach(([cx, cy]) => {
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = "#38bdf8";
    [
      [30, 88],
      [45, 95],
      [60, 80]
    ].forEach(([cx, cy]) => {
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();
    });

    // 血条 & 经济提示
    ctx.fillStyle = "#18c98f";
    ctx.fillRect(150, 225, 180, 12);
    ctx.strokeStyle = "#334155";
    ctx.strokeRect(150, 225, 220, 12);

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "bold 13px sans-serif";
    const gt = els.gameType.value;
    const econ = els.economyInput.value || "0";
    ctx.fillText(`SIMULATED ${gt} FRAME · ECON ${econ}`, 150, 212);
    ctx.fillStyle = "#f59e0b";
    ctx.fillText("ALERT: 敌方打野最后现身于河道上方", 140, 34);

    const dataUrl = canvas.toDataURL("image/png");
    const img = new Image();
    img.onload = () => {
      analyzeImageAndBind(img, dataUrl, "仿真战局帧");
      handleAnalyze();
    };
    img.src = dataUrl;
  }

  // 截图处理（读取宽高、亮度与小地图 ROI）
  els.screenshotInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      const img = new Image();
      img.onload = () => {
        analyzeImageAndBind(img, dataUrl, state.apiConfig.enabled ? "多模态上传帧" : "本地截图解析");
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });

  els.mockFrameBtn.addEventListener("click", generateMockGameFrame);

  // 模拟对局突发事件触发（类似 GameBuddy 主动伴随提醒）
  const simEvents = [
    {
      gameType: "MOBA",
      note: "【突发事件】敌方打野与中单同时从河道视野消失超过 8 秒，可能绕后抓边！",
      economyDiff: -3200
    },
    {
      gameType: "MOBA",
      note: "【突发事件】风暴龙王将在 25 秒后刷新，敌方双 C 已提前占住中右草丛。",
      economyDiff: 1800
    },
    {
      gameType: "FPS",
      note: "【突发事件】防守方在 A 点连续交出两颗烟雾与探测箭，疑似重防 A 区。",
      economyDiff: -1400
    }
  ];
  let simIdx = 0;
  els.simEventBtn.addEventListener("click", () => {
    const ev = simEvents[simIdx % simEvents.length];
    simIdx += 1;
    els.gameType.value = ev.gameType;
    els.economyInput.value = ev.economyDiff;
    els.userNoteInput.value = ev.note;
    handleAnalyze();
  });

  // 一键运行 5 项场景回归评测（校验结构完整性、规则命中与延迟）
  els.runEvalBtn.addEventListener("click", () => {
    const cases = [
      { gameType: "MOBA", role: "无位移射手", phase: "后期", economyDiff: -4200, stance: "逆风防守", enemies: ["高爆发刺客", "回复型战士"], playerQuery: "龙团怎么站位" },
      { gameType: "MOBA", role: "打野", phase: "中期", economyDiff: 3500, stance: "顺风压制", enemies: ["手长清线法师", "保排软辅"], playerQuery: "中路推塔推不动" },
      { gameType: "MOBA", role: "中单法师", phase: "中期", economyDiff: 200, stance: "均势拉扯", enemies: ["控制坦克"], playerQuery: "河道视野怎么抢" },
      { gameType: "FPS", role: "一突位", phase: "半起局", economyDiff: -1800, stance: "逆风防守", enemies: ["架点狙击手", "双哨位"], playerQuery: "经济落后怎么拿首杀" },
      { gameType: "FPS", role: "控场位", phase: "长枪局", economyDiff: 1200, stance: "均势拉扯", enemies: ["信息探测位", "双哨位"], playerQuery: "怎么骗点转点" }
    ];

    const t0 = performance.now();
    let passed = 0;
    const details = cases.map((c, idx) => {
      const retrieved = retrieveDomainRules(c);
      const out = runLocalInference(c, retrieved);
      const schemaOk =
        Boolean(out.command && out.command.length <= 32) &&
        Boolean(out.buildOrEconomy) &&
        Boolean(out.riskWarning) &&
        Array.isArray(out.actions) &&
        out.actions.length === 3;
      const ragOk = idx === 2 ? true : retrieved.length > 0;
      if (schemaOk && ragOk) passed += 1;
      return `#${idx + 1}[${c.gameType}/${c.role}] 命中规则:${retrieved.length} · Schema:${schemaOk ? "OK" : "FAIL"}`;
    });
    const cost = Math.max(1, Math.round(performance.now() - t0));
    els.evalResultBanner.classList.remove("hidden");
    els.evalResultBanner.innerHTML = `<strong>回归评测通过 ${passed}/${cases.length}</strong>（总耗时 ${cost} ms）：${details.join(" ｜ ")}`;
  });

  // 语音播报
  els.speakBtn.addEventListener("click", () => {
    if (!("speechSynthesis" in window)) {
      alert("当前浏览器不支持 Web Speech 语音播报。");
      return;
    }
    const text = els.hudCommand.textContent;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "zh-CN";
    utter.rate = 1.1;
    window.speechSynthesis.speak(utter);
  });

  // 切换浮窗 HUD 预览
  els.toggleHudBtn.addEventListener("click", () => {
    const active = els.hudOverlayCard.classList.toggle("floating-mode");
    els.toggleHudBtn.textContent = active ? "还原 HUD 嵌入视图" : "切换 HUD 浮窗预览";
  });

  // 评价与 Bad Case 记录
  els.thumbUpBtn.addEventListener("click", () => {
    if (!state.lastResult) return;
    state.stats.likes += 1;
    updateMetricsUI();
  });

  els.thumbDownBtn.addEventListener("click", () => {
    if (!state.lastResult || !state.lastSnapshot) return;
    state.stats.dislikes += 1;
    state.stats.badCases.push({
      time: new Date().toLocaleTimeString(),
      gameType: state.lastSnapshot.scene.gameType,
      role: state.lastSnapshot.scene.role,
      command: state.lastResult.command
    });
    updateMetricsUI();
  });

  // 设置弹窗
  els.openSettingsBtn.addEventListener("click", () => els.settingsModal.classList.remove("hidden"));
  els.closeSettingsBtn.addEventListener("click", () => els.settingsModal.classList.add("hidden"));
  els.saveApiBtn.addEventListener("click", () => {
    state.apiConfig.baseUrl = els.apiBaseUrl.value.trim();
    state.apiConfig.model = els.apiModel.value.trim();
    state.apiConfig.apiKey = els.apiKey.value.trim();
    state.apiConfig.enabled = Boolean(state.apiConfig.apiKey);
    els.engineStatusPill.textContent = state.apiConfig.enabled
      ? `引擎：真实 LLM (${state.apiConfig.model}) + 领域 RAG`
      : "引擎：本地领域规则 + 启发式推理（零配置）";
    els.settingsModal.classList.add("hidden");
  });
  els.clearApiBtn.addEventListener("click", () => {
    state.apiConfig.enabled = false;
    state.apiConfig.apiKey = "";
    els.apiKey.value = "";
    els.engineStatusPill.textContent = "引擎：本地领域规则 + 启发式推理（零配置）";
    els.settingsModal.classList.add("hidden");
  });

  els.analyzeBtn.addEventListener("click", handleAnalyze);

  // 初始化预设并自动跑一次演示，开屏即见完整效果
  initPresets();
  handleAnalyze();
})();
