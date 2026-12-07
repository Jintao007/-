// 领域知识库：模拟“领域模型 + 规则检索（RAG）”，减少纯大模型对话的幻觉与长文本延迟
window.GAME_AI_KB = {
  presets: [
    {
      id: "moba_late_behind",
      label: "MOBA · 逆风高地守家（射手位）",
      gameType: "MOBA",
      gameName: "王者荣耀 / MOBA 5v5",
      role: "发育路射手（无位移大核）",
      phase: "后期（16分钟+ / 龙团关键期）",
      economyDiff: -4200,
      enemies: ["高爆发刺客", "强开团坦克", "回复型战士"],
      userNote: "对面刺客一直在绕后，风暴龙王快刷新了，队友总想出去接团",
      screenshotTag: "高地塔下兵线交汇 · 敌方刺客视野消失 8 秒"
    },
    {
      id: "moba_mid_ahead",
      label: "MOBA · 顺风控龙压塔（打野位）",
      gameType: "MOBA",
      gameName: "王者荣耀 / MOBA 5v5",
      role: "节奏型刺客打野",
      phase: "中期（10分钟 · 主宰/暴君刷新）",
      economyDiff: 3500,
      enemies: ["手长清线法师", "保排软辅", "后期发育射手"],
      userNote: "我们优势3500但中路二塔一直推不进去，对面清线太快",
      screenshotTag: "敌方中二塔血量 65% · 我方双边兵线过河道"
    },
    {
      id: "fps_eco_round",
      label: "FPS · 劣势半起局残局（决斗/突破位）",
      gameType: "FPS",
      gameName: "无畏契约 / 战术射击",
      role: "一突 / 信息突破位",
      phase: "下半场第 5 回合（经济落后）",
      economyDiff: -1800,
      enemies: ["架点狙击手", "双哨位防守", "信息探测位"],
      userNote: "这局队友只够起半甲+冲锋枪，对面大概率有大狙架 A 大",
      screenshotTag: "A Main 烟雾未散 · 团队平均经济 2300"
    }
  ],

  rules: [
    {
      id: "KB-MOBA-01",
      gameType: "MOBA",
      matchKeywords: ["高爆发刺客", "无位移", "射手", "逆风"],
      title: "无位移核心面对突进刺客的保命优先级",
      recommendation: "优先补【不祥征兆 / 名刀司命 / 复活甲】之一，站位退至辅助身位后 1.5 个闪现距离。",
      rationale: "逆风期核心输出存活时间 > 极限伤害面板；掉点一次直接丢失风暴龙王与高地。"
    },
    {
      id: "KB-MOBA-02",
      gameType: "MOBA",
      matchKeywords: ["回复型战士", "逆风", "后期"],
      title: "高回复前排克制装备触发条件",
      recommendation: "确认团队中单或射手至少有 1 件重伤装（梦魇之牙 / 制裁之刃），否则禁止拉长拉扯战。",
      rationale: "未挂重伤情况下持续消耗会被敌方通过野怪/兵线反吸回满。"
    },
    {
      id: "KB-MOBA-03",
      gameType: "MOBA",
      matchKeywords: ["逆风", "龙团", "高地"],
      title: "4K+ 经济劣势龙区决策原则",
      recommendation: "先清双边兵线牵制，再卡龙坑外侧草丛抢视野；若刺客未露头，严禁脸探河道。",
      rationale: "经济差超过 4000 时正面 5v5 胜率低于 25%，应利用兵线时间差逼迫敌方分人。"
    },
    {
      id: "KB-MOBA-04",
      gameType: "MOBA",
      matchKeywords: ["顺风", "清线法师", "推塔", "打野", "中期"],
      title: "高地/二塔清线僵局破局策略",
      recommendation: "停止中路无意义消耗，转做暗影主宰并卡三线同步推进（1-3-1 或 4-1 分带），绕后切断清线法师转线路径。",
      rationale: "手长法师正面清线效率极高，需借助龙兵抗塔与视野压迫制造多打少窗口。"
    },
    {
      id: "KB-MOBA-05",
      gameType: "MOBA",
      matchKeywords: ["保排软辅", "后期发育射手", "打野"],
      title: "切入时机与假视野诱饵",
      recommendation: "第一波进场不交全部位移，先逼出软辅保命技能或虚晃露头后绕侧翼二次切入。",
      rationale: "软辅保护真空期通常为 8~12 秒，二段进场成功率显著高于强行换核。"
    },
    {
      id: "KB-FPS-01",
      gameType: "FPS",
      matchKeywords: ["半起", "经济落后", "冲锋枪", "狙击手"],
      title: "半起局反制长枪架点原则",
      recommendation: "避开超远长通道干拉，集中 2~3 名队友道具爆弹强提近点（如近距离闪光+烟雾），争取打掉 1 把长枪并保枪或转点。",
      rationale: "冲锋枪在 25 米外衰减严重，唯有压缩交火距离才能放大射速与移动射击优势。"
    },
    {
      id: "KB-FPS-02",
      gameType: "FPS",
      matchKeywords: ["双哨位", "架点狙击手", "信息探测位"],
      title: "多哨位防区信息骗点策略",
      recommendation: "开局先用低成本技能试探预设陷阱并制造声响逼出探测技能，留足二次转点时间（≥35秒）。",
      rationale: "哨位技能主要依赖区域锁定，一旦被拉扯换区其防守价值大幅下降。"
    }
  ]
};
