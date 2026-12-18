import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const API_URL = "http://www.xhup.club/Xhup/Search/searchCode";

const ALIASES = {
  横: "一",
  竖: "丨",
  撇: "丿",
  点: "丶",
  折: "乛",
  捺: "乀",
  ㄟ: "乀",
  "㇏": "乀",
  "⻌": "辶",
  "⻍": "辶",
  "⻏": "阝",
  鳥: "鸟",
  馬: "马",
  魚: "鱼",
  車: "车",
  糹: "纟",
  飠: "饣",
  門: "门",
  釒: "钅",
  即左: "既左",
};

const INITIALS_REVERSE = { zh: "v", ch: "i", sh: "u" };
const KEYMAP = {
  q: ["iu"],
  w: ["ei"],
  e: ["e"],
  r: ["uan"],
  t: ["ue", "üe"],
  y: ["un"],
  u: ["u"],
  i: ["i"],
  o: ["o", "uo"],
  p: ["ie"],
  a: ["a"],
  s: ["ong", "iong"],
  d: ["ai"],
  f: ["en"],
  g: ["eng"],
  h: ["ang"],
  j: ["an"],
  k: ["ing", "uai"],
  l: ["iang", "uang"],
  z: ["ou"],
  x: ["ia", "ua"],
  c: ["ao"],
  v: ["ui", "ü"],
  b: ["in"],
  n: ["iao"],
  m: ["ian"],
};

function encodePinyin(pinyin) {
  const p = pinyin.toLowerCase().replace(/v/g, "ü");
  if (/^[aoe]/.test(p)) {
    if (p.length === 1) return p + p;
    if (p.length === 2) return p;
  }
  const initial = p.match(/^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])/);
  if (!initial) {
    const k = Object.keys(KEYMAP).find((key) => KEYMAP[key].includes(p));
    return k ? p[0] + k : "";
  }
  const first = INITIALS_REVERSE[initial[0]] || initial[0];
  const final = p.slice(initial[0].length);
  const key = Object.keys(KEYMAP).find((k) => KEYMAP[k].includes(final));
  return key ? first + key : "";
}

function normalizeRoot(raw) {
  const plain = raw.trim();
  return ALIASES[plain] ?? plain;
}

function findRoot(raw, roots) {
  const normalized = normalizeRoot(raw);
  const exact = roots.find((entry) => entry.root === normalized);
  if (exact) return exact;
  return roots.find(
    (entry) =>
      normalized.startsWith(entry.root) &&
      /^[A-Za-z\u00C0-\u024F]+$/.test(normalized.slice(entry.root.length)),
  );
}

function makeRequestBody(chars) {
  const word = chars.join("");
  const sign = createHash("md5").update(`fjc_xhup${word}`).digest("hex");
  return new URLSearchParams({ search_word: word, sign }).toString();
}

async function queryBatch(chars) {
  const response = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: makeRequestBody(chars),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  if (!data || data.msg !== "success" || !Array.isArray(data.list_dz)) {
    throw new Error("Unexpected response format from xhup.club");
  }
  const wanted = new Set(chars);
  const out = new Map();
  for (const row of data.list_dz) {
    if (!Array.isArray(row) || row.length < 7) continue;
    const [header, split, firstRoot, lastRoot, firstKey, lastKey, character] = row;
    if (!wanted.has(character)) continue;
    if (!/^[a-z]$/.test(firstKey) || !/^[a-z]$/.test(lastKey)) continue;
    const codes = [...header.matchAll(/\b([a-z]{4})([-*]*)/g)].map((m) => ({
      value: m[1],
      avoidsFullCode: m[2].includes("-"),
      rare: m[2].includes("*"),
    }));
    const decomposition = split.trim().split(/\s+/u).filter(Boolean);
    if (
      !codes.length ||
      !decomposition.length ||
      codes.some((c) => c.value.slice(2) !== firstKey + lastKey)
    ) {
      continue;
    }
    out.set(character, {
      character,
      decomposition,
      firstRoot,
      lastRoot,
      firstKey,
      lastKey,
      codes,
    });
  }
  return out;
}

const CURATED_SEEDS = [
  // 26 golden benchmark chars (24 examples.json + 办 + 主)
  "鹤明中忠丰禾国闻春爱行一木平回日目玉这建天你挂河办主",
  // Single strokes, derived, crossing, insertion, dual-role contrast
  "乙二十丁厂七卜八人入儿几九了乃刀力又三干于亏士土工才寸下大丈与万上小口山巾千乞川亿个勺久凡及夕丸广亡门义之尸弓己已巳子卫也女飞刃习叉马乡王开井夫元专云扎艺五支厅不太犬区历友匹车巨牙屯比互切瓦止少冈贝内水见午牛手毛气升长仁什片仆化仍仅斤爪反介父从今凶分乏公仓月氏勿欠风丹匀乌凤勾文六方火为斗忆订计户认心尺引丑巴孔队以允予劝双书",
  // Enclosure & walking
  "圆园团围困固图因问间闲闪闷闯闹匠医同周网画函庄店座床病痛瘦疾疲进远近送连还追通退道遇过造选边达运延庭廷挺健键",
  // Component-specific coverage (all 88 components represented in real chars)
  "危负色免角急象鱼生告先竹笑笔算等第答简管箱学觉党常当赏堂营肖省光尚尝恭慕添差着养美善群前盖跑跳路跟跨跃距踏踢官师归勇通预矛柔看拜拿掌青静清精晴情请表责素毒卷圈券拳胜腾左在有布存灰装袋裂裁哀展丧泰奏秦奉棒捧带滞皆批混昆观现视规览既即朗浪郎余除涂茶途斜具真直置值县其期基斯旗欺缺缸陶摇遥窑很恨根银眼限貌豹猫得往待律微德征虎虚处虑戏肤老考者都教孝杀杂条亲新录绿求黎礼社神祝祖福被补初袖裤",
  // Homophone disambiguation & key balance
  "和喝合盒荷钟种终众重名鸣命铭件检减雨语育宇时事实室试是世使市史意议易艺益异机际极集级技理利例离丽励起汽器企奇齐星性形兴型醒幸评屏瓶苹封峰蜂逢轻倾锅法罚打搭她它塔妈码骂麻折哲遮住注柱助著筑珠逐树数熟属述输舒束术房放防访仿芳场唱畅衫删扇线鲜显险献言研严演颜验沿盐甜填典垫标感敢赶甘杆凯慨温稳纹任忍",
  // Extra balance for rarer keys (a, c, e, g, i, n, o, q, r, s, t, v, w, x, y, z)
  "草菜花茶苦落蓝藏苍节苏范芽茂荣荒芒莫耳取联职聊聚聪声聘耿耶圣鸟鸡鸭鹅鸽鸥鹰鸦鹊鹏牛特物牧牵牲牢牺牲鲸鲤鲁鲍鲨晴暖暗晚早晓映昨景晶暑暮暴最望朝朋服胶脑脚腿腰胆胖肿眉睡睁盼眯瞄盯瞧瞪祥禅祷祸禁祈祠祭狗猪猴狐狼狮猛猎独猜犹狂狠犯状丝红紫经结给统续练织细纸组约纯纳纲罗罪罚署罢罩蜀田界男留略番异畏畜畔累签筹策箭符踩蹲踪迹践身射躲躺躬躯谢",
  // Balance for g/n/t first-key and i/q last-key
  "广度庆应底序库引张强弧功巧攻项好奶姐妹姑姓始妻妥姜农地场块城域培基堂填境软轮转辆轨载顺训州原厚胀虹蚁蜜虽昼纽卧盛诚邮屈础切舌迁伏默然岳兵曹姐租粗祖阻宜球救",
];

// Curated context words for polyphonic characters in 4-key combo mode
const CONTEXT_MAP = {
  "行:hang": "银行",
  "行:xing": "行走",
  "中:zhong": "中国",
  "长:chang": "长短",
  "长:zhang": "成长",
  "重:zhong": "重要",
  "重:chong": "重新",
  "和:he": "和平",
  "还:hai": "还有",
  "还:huan": "归还",
  "着:zhe": "看着",
  "着:zhao": "着急",
  "朝:chao": "朝代",
  "朝:zhao": "朝阳",
  "数:shu": "数学",
  "种:zhong": "种子",
  "觉:jue": "觉得",
  "觉:jiao": "睡觉",
  "传:chuan": "传递",
  "乐:le": "快乐",
  "乐:yue": "音乐",
  "差:cha": "差别",
  "参:can": "参加",
  "调:diao": "调查",
  "调:tiao": "调整",
  "省:sheng": "节省",
  "藏:cang": "收藏",
  "量:liang": "力量",
  "看:kan": "看见",
  "间:jian": "时间",
  "当:dang": "当然",
  "发:fa": "发现",
  "干:gan": "干净",
  "空:kong": "天空",
  "难:nan": "困难",
  "正:zheng": "正确",
  "分:fen": "分别",
  "好:hao": "友好",
  "为:wei": "因为",
  "得:de": "得到",
  "地:di": "大地",
  "给:gei": "给你",
  "单:dan": "名单",
  "落:luo": "落叶",
  "约:yue": "约定",
  "称:cheng": "称重",
  "弹:tan": "弹琴",
  "薄:bo": "薄荷",
  "这:zhe": "这个",
  "都:dou": "都是",
  "教:jiao": "教育",
  "强:qiang": "强大",
  "供:gong": "提供",
  "假:jia": "假如",
  "倒:dao": "倒下",
  "便:bian": "方便",
  "似:si": "似乎",
  "任:ren": "任务",
  "切:qie": "切开",
  "处:chu": "处理",
  "奇:qi": "奇妙",
  "应:ying": "应该",
  "度:du": "温度",
  "折:zhe": "折叠",
  "片:pian": "片段",
  "相:xiang": "相信",
  "结:jie": "结果",
  "兴:xing": "兴趣",
  "观:guan": "观察",
  "转:zhuan": "转变",
  "载:zai": "加载",
  "露:lu": "露水",
};

const EXTRA_PINYIN = {
  鹤: ["he"],
  明: ["ming"],
  忠: ["zhong"],
  丰: ["feng"],
  禾: ["he"],
  国: ["guo"],
  闻: ["wen"],
  春: ["chun"],
  爱: ["ai"],
  一: ["yi"],
  木: ["mu"],
  平: ["ping"],
  回: ["hui"],
  日: ["ri"],
  目: ["mu"],
  玉: ["yu"],
  建: ["jian"],
  天: ["tian"],
  你: ["ni"],
  挂: ["gua"],
  河: ["he"],
  办: ["ban"],
  主: ["zhu"],
  乙: ["yi"],
  喝: ["he"],
  合: ["he"],
  盒: ["he"],
  荷: ["he"],
  钟: ["zhong"],
  终: ["zhong"],
  众: ["zhong"],
  名: ["ming"],
  鸣: ["ming"],
  命: ["ming"],
  铭: ["ming"],
  见: ["jian"],
  件: ["jian"],
  健: ["jian"],
  简: ["jian"],
  检: ["jian"],
  减: ["jian"],
  雨: ["yu"],
  鱼: ["yu"],
  语: ["yu"],
  预: ["yu"],
  与: ["yu"],
  育: ["yu"],
  遇: ["yu"],
  宇: ["yu"],
  时: ["shi"],
  事: ["shi"],
  实: ["shi"],
  室: ["shi"],
  视: ["shi"],
  试: ["shi"],
  是: ["shi"],
  世: ["shi"],
  使: ["shi"],
  市: ["shi"],
  师: ["shi"],
  石: ["shi"],
  史: ["shi"],
  十: ["shi"],
  以: ["yi"],
  已: ["yi"],
  意: ["yi"],
  义: ["yi"],
  议: ["yi"],
  易: ["yi"],
  艺: ["yi"],
  亿: ["yi"],
  医: ["yi"],
  益: ["yi"],
  异: ["yi"],
  机: ["ji"],
  记: ["ji"],
  计: ["ji"],
  际: ["ji"],
  极: ["ji"],
  集: ["ji"],
  级: ["ji"],
  急: ["ji"],
  既: ["ji"],
  即: ["ji"],
  己: ["ji"],
  几: ["ji"],
  基: ["ji"],
  技: ["ji"],
  力: ["li"],
  立: ["li"],
  里: ["li"],
  理: ["li"],
  礼: ["li"],
  历: ["li"],
  利: ["li"],
  例: ["li"],
  离: ["li"],
  丽: ["li"],
  励: ["li"],
  期: ["qi"],
  起: ["qi"],
  气: ["qi"],
  汽: ["qi"],
  器: ["qi"],
  企: ["qi"],
  齐: ["qi"],
  旗: ["qi"],
  七: ["qi"],
  其: ["qi"],
  星: ["xing"],
  性: ["xing"],
  形: ["xing"],
  型: ["xing"],
  醒: ["xing"],
  幸: ["xing"],
  评: ["ping"],
  屏: ["ping"],
  瓶: ["ping"],
  苹: ["ping"],
  风: ["feng"],
  封: ["feng"],
  峰: ["feng"],
  蜂: ["feng"],
  逢: ["feng"],
  青: ["qing"],
  清: ["qing"],
  轻: ["qing"],
  情: ["qing"],
  请: ["qing"],
  晴: ["qing"],
  倾: ["qing"],
  果: ["guo"],
  过: ["guo"],
  锅: ["guo"],
  法: ["fa"],
  罚: ["fa"],
  乏: ["fa"],
  大: ["da"],
  打: ["da"],
  达: ["da"],
  答: ["da"],
  搭: ["da"],
  他: ["ta"],
  她: ["ta"],
  它: ["ta"],
  踏: ["ta"],
  塔: ["ta"],
  马: ["ma"],
  妈: ["ma"],
  码: ["ma"],
  骂: ["ma"],
  麻: ["ma"],
  者: ["zhe"],
  哲: ["zhe"],
  遮: ["zhe"],
  住: ["zhu"],
  注: ["zhu"],
  柱: ["zhu"],
  助: ["zhu"],
  祝: ["zhu"],
  著: ["zhu"],
  筑: ["zhu"],
  珠: ["zhu"],
  逐: ["zhu"],
  书: ["shu"],
  树: ["shu"],
  熟: ["shu"],
  属: ["shu"],
  述: ["shu"],
  输: ["shu"],
  舒: ["shu"],
  束: ["shu"],
  术: ["shu"],
  方: ["fang"],
  房: ["fang"],
  放: ["fang"],
  防: ["fang"],
  访: ["fang"],
  仿: ["fang"],
  芳: ["fang"],
  常: ["chang"],
  场: ["chang"],
  厂: ["chang"],
  唱: ["chang"],
  尝: ["chang"],
  畅: ["chang"],
  山: ["shan"],
  善: ["shan"],
  闪: ["shan"],
  衫: ["shan"],
  删: ["shan"],
  扇: ["shan"],
  先: ["xian"],
  现: ["xian"],
  线: ["xian"],
  限: ["xian"],
  鲜: ["xian"],
  显: ["xian"],
  险: ["xian"],
  献: ["xian"],
  县: ["xian"],
  闲: ["xian"],
  眼: ["yan"],
  言: ["yan"],
  研: ["yan"],
  严: ["yan"],
  演: ["yan"],
  延: ["yan"],
  颜: ["yan"],
  验: ["yan"],
  沿: ["yan"],
  盐: ["yan"],
  田: ["tian"],
  添: ["tian"],
  甜: ["tian"],
  填: ["tian"],
  点: ["dian"],
  电: ["dian"],
  店: ["dian"],
  典: ["dian"],
  垫: ["dian"],
  表: ["biao"],
  标: ["biao"],
  感: ["gan"],
  敢: ["gan"],
  赶: ["gan"],
  甘: ["gan"],
  杆: ["gan"],
  开: ["kai"],
  凯: ["kai"],
  慨: ["kai"],
  文: ["wen"],
  问: ["wen"],
  温: ["wen"],
  稳: ["wen"],
  纹: ["wen"],
  人: ["ren"],
  认: ["ren"],
  忍: ["ren"],
  仁: ["ren"],
  刃: ["ren"],
};

const SPECIAL_RULE_OVERRIDES = {
  鹤: "crossing",
  中: "crossing",
  丰: "crossing",
  春: "first-last",
  国: "first-last",
  明: "first-last",
  闻: "first-last",
  平: "insertion",
  木: "insertion",
  办: "insertion",
  禾: "derived",
  玉: "derived",
  主: "derived",
  天: "derived",
  日: "first-last",
  目: "first-last",
  这: "walking",
  建: "walking",
  忠: "first-last",
  一: "single",
  乙: "single",
};

const DERIVED_CHARS = new Set([
  "禾",
  "玉",
  "主",
  "天",
  "本",
  "末",
  "太",
  "犬",
  "白",
  "自",
  "百",
  "丸",
  "刃",
  "叉",
  "凡",
  "勺",
  "乏",
  "氏",
  "斥",
  "术",
  "失",
  "朱",
  "未",
  "灭",
  "午",
  "夫",
  "尺",
  "尸",
  "户",
  "少",
  "必",
]);

function inferRuleId(entry) {
  if (SPECIAL_RULE_OVERRIDES[entry.character]) return SPECIAL_RULE_OVERRIDES[entry.character];
  if (entry.decomposition.length === 1 && entry.firstKey === entry.lastKey) return "single";
  const firstNorm = normalizeRoot(entry.firstRoot);
  if (firstNorm === "辶" || firstNorm === "廴") return "walking";
  if (DERIVED_CHARS.has(entry.character)) return "derived";
  return "first-last";
}

function extractPinyinMapFromSource(sourceText) {
  const map = new Map();
  for (const m of sourceText.matchAll(/([\u4e00-\u9fff]):([a-zü]+)/g)) {
    const [, han, py] = m;
    const list = map.get(han) ?? [];
    if (!list.includes(py)) list.push(py);
    map.set(han, list);
  }
  return map;
}

async function main() {
  const targetRootNotesPath = path.join(ROOT_DIR, "src/shape/data/root-notes.json");
  const rootsArgIndex = process.argv.indexOf("--roots");
  const externalRootsArg =
    rootsArgIndex >= 0 ? process.argv[rootsArgIndex + 1] : process.env.FLYPY_ROOT_NOTES;
  const sourceRootPath = externalRootsArg
    ? path.resolve(process.cwd(), externalRootsArg)
    : targetRootNotesPath;

  const rootNotesRaw = JSON.parse(await readFile(sourceRootPath, "utf8"));
  const roots = rootNotesRaw.roots;

  if (path.resolve(sourceRootPath) !== path.resolve(targetRootNotesPath)) {
    await mkdir(path.dirname(targetRootNotesPath), { recursive: true });
    await writeFile(targetRootNotesPath, JSON.stringify(rootNotesRaw, null, 2) + "\n", "utf8");
    console.log(`Copied ${roots.length} roots to ${path.relative(ROOT_DIR, targetRootNotesPath)}`);
  } else {
    console.log(
      `Loaded ${roots.length} roots from ${path.relative(ROOT_DIR, targetRootNotesPath)}`,
    );
  }

  const dataTs = await readFile(path.join(ROOT_DIR, "src/data.ts"), "utf8");
  const extraTs = await readFile(path.join(ROOT_DIR, "src/extra-practice-data.ts"), "utf8");
  const pinyinMap = extractPinyinMapFromSource(dataTs + "\n" + extraTs);

  for (const key of Object.keys(CONTEXT_MAP)) {
    const [han, py] = key.split(":");
    const list = pinyinMap.get(han) ?? [];
    if (!list.includes(py)) list.unshift(py);
    pinyinMap.set(han, list);
  }
  for (const [han, pys] of Object.entries(EXTRA_PINYIN)) {
    const list = pinyinMap.get(han) ?? [];
    for (const py of pys) {
      if (!list.includes(py)) list.push(py);
    }
    pinyinMap.set(han, list);
  }

  const seen = new Set();
  const chars = [];
  for (const chunk of CURATED_SEEDS) {
    for (const ch of Array.from(chunk)) {
      if (!/^\p{Unified_Ideograph}$/u.test(ch) || seen.has(ch)) continue;
      seen.add(ch);
      chars.push(ch);
    }
  }
  const targetChars = chars;
  console.log(`Querying ${targetChars.length} unique characters in batches of 35...`);

  const fetched = new Map();
  for (let i = 0; i < targetChars.length; i += 35) {
    const batch = targetChars.slice(i, i + 35);
    const res = await queryBatch(batch);
    for (const [k, v] of res) fetched.set(k, v);
    if (i + 35 < targetChars.length) await new Promise((r) => setTimeout(r, 150));
  }

  const verified = [];
  const rejected = [];
  const firstCounts = Object.fromEntries(Array.from("abcdefghijklmnopqrstuvwxyz", (k) => [k, 0]));
  const lastCounts = Object.fromEntries(Array.from("abcdefghijklmnopqrstuvwxyz", (k) => [k, 0]));

  for (const ch of targetChars) {
    const item = fetched.get(ch);
    if (!item) {
      rejected.push({ ch, reason: "not-returned" });
      continue;
    }
    const rFirst = findRoot(item.firstRoot, roots);
    const rLast = findRoot(item.lastRoot, roots);
    if (!rFirst || !rLast) {
      rejected.push({ ch, reason: `unknown-root:${item.firstRoot}/${item.lastRoot}` });
      continue;
    }
    if (rFirst.key !== item.firstKey || rLast.key !== item.lastKey) {
      rejected.push({
        ch,
        reason: `key-mismatch:${item.firstRoot}(${rFirst.key}!=${item.firstKey})/${item.lastRoot}(${rLast.key}!=${item.lastKey})`,
      });
      continue;
    }

    const normDecomp = item.decomposition.map((tok) => {
      const m = findRoot(tok, roots);
      return m ? m.root : normalizeRoot(tok);
    });
    const ruleId = inferRuleId(item);
    const firstRootClean = rFirst.root;
    const lastRootClean = rLast.root;
    if (ruleId === "walking") {
      if (item.firstKey !== "z" || !["辶", "廴"].includes(firstRootClean)) {
        rejected.push({ ch, reason: `walking-invariant:${firstRootClean}/${item.firstKey}` });
        continue;
      }
    } else if (normDecomp[0] !== firstRootClean || normDecomp.at(-1) !== lastRootClean) {
      rejected.push({
        ch,
        reason: `decomp-mismatch:${normDecomp.join(",")} vs ${firstRootClean}/${lastRootClean}`,
      });
      continue;
    }

    const knownPys = pinyinMap.get(ch) ?? [];
    const codes = item.codes.map((c) => {
      const soundCode = c.value.slice(0, 2);
      const shapeCode = c.value.slice(2, 4);
      const matchedPy = knownPys.find((py) => encodePinyin(py) === soundCode);
      const contextWord = matchedPy ? CONTEXT_MAP[`${ch}:${matchedPy}`] : undefined;
      return {
        fullCode: c.value,
        soundCode,
        shapeCode,
        ...(matchedPy ? { pinyin: matchedPy } : {}),
        ...(contextWord ? { contextWord } : {}),
        avoidsFullCode: c.avoidsFullCode,
        rare: c.rare,
      };
    });

    const isCore = "鹤明中忠丰禾国闻春爱行一木平回日目玉这建天你挂河办主".includes(ch);
    verified.push({
      character: ch,
      decomposition: item.decomposition,
      firstRoot: item.firstRoot,
      lastRoot: item.lastRoot,
      firstKey: item.firstKey,
      lastKey: item.lastKey,
      codes,
      ruleId,
      tier: isCore ? "core" : "common",
    });
    firstCounts[item.firstKey]++;
    lastCounts[item.lastKey]++;
  }

  const bankPayload = {
    verifiedAt: new Date().toISOString().slice(0, 10),
    count: verified.length,
    entries: verified,
  };

  const targetBankPath = path.join(ROOT_DIR, "src/shape/data/bank.json");
  await writeFile(targetBankPath, JSON.stringify(bankPayload, null, 2) + "\n", "utf8");

  console.log(`\nVerified ${verified.length} entries (rejected ${rejected.length})`);
  if (rejected.length) console.log("Rejected:", rejected);
  const lowFirst = Object.entries(firstCounts).filter(([, n]) => n < 8);
  const lowLast = Object.entries(lastCounts).filter(([, n]) => n < 8);
  console.log("First-key min:", Math.min(...Object.values(firstCounts)), "low(<8):", lowFirst);
  console.log("Last-key min:", Math.min(...Object.values(lastCounts)), "low(<8):", lowLast);
  const withPinyin = verified.filter((e) => e.codes.some((c) => c.pinyin));
  const bySound = new Map();
  for (const e of withPinyin) {
    for (const c of e.codes) {
      if (!c.pinyin) continue;
      const list = bySound.get(c.soundCode) ?? [];
      if (!list.includes(e.character)) list.push(e.character);
      bySound.set(c.soundCode, list);
    }
  }
  const homophoneGroups = [...bySound.entries()].filter(([, list]) => list.length >= 2);
  console.log(
    `With verified pinyin: ${withPinyin.length}, homophone groups (>=2): ${homophoneGroups.length}`,
  );
  console.log("First-key counts:", firstCounts);
  console.log("Last-key counts:", lastCounts);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
