/* 🔁 استقبال البيانات المنقولة من الرابط القديم (school-cs.github.io/quran-sunnah)
   تصل في جزء الرابط بعد # فقط (لا تُرسل إلى أي خادم)، وتُكتب قبل تشغيل التطبيق.
   لا تُستبدل أي قيمة موجودة مسبقًا على هذا الرابط. */
(function(){
  try {
    const h = location.hash;
    if (h.indexOf("#migrate=") !== 0) return;
    const b = h.slice(9).replace(/-/g, "+").replace(/_/g, "/");
    const pkt = JSON.parse(decodeURIComponent(escape(atob(b))));
    const d = (pkt && pkt.app === "quran-app" && pkt.data) || {};
    let n = 0;
    Object.keys(d).forEach(k => { if (k !== "offlineFull" && localStorage.getItem(k) === null) { localStorage.setItem(k, String(d[k])); n++; } });
    const to = typeof pkt.to === "string" && /^#[\w\-]*$/.test(pkt.to) ? pkt.to : "";
    history.replaceState(null, "", location.pathname + location.search + to);
    sessionStorage.setItem("migratedMsg", pkt.offline ? "2" : (n ? "1" : ""));
  } catch (e) {
    try { history.replaceState(null, "", location.pathname + location.search); } catch (_) {}
  }
})();
/* 📌 صفحات «أكمل من حيث توقفت» (تُعرّف أولًا لأن التوجيه قد يعمل أثناء التحميل) */
const RESUME_VIEWS = {
  fadail: "#fadailList .hadith-card",
  adab: "#adabList .hadith-card",
  qdhikr: "#qdhikrList .hadith-card",
  tarhib: "#tarhibList .hadith-card",
  names: "#asmaContainer .hadith-card",
  asma2: "#asma2Content .hadith-card"
};
let resumeArmed = null, resumeTimer = null;

let rotateIndex = 0;

// ⏱️ الإعدادات
const scrollDuration = 30000; // مدة حركة النص (30 ثانية)
const pauseAfter = 5000;      // الفاصل قبل النص التالي (5 ثوانٍ)

    let isHomeActive = true;   // هل الصفحة الرئيسية نشطة؟
let ayahTimer = null;     // مؤقّت شريط الآيات
    
    let completionMode = localStorage.getItem('completionMode') || 'vibrate';
// القيم الممكنة: 'none' | 'vibrate' | 'sound'
  function setCompletionMode(val){
  completionMode = val;
  localStorage.setItem('completionMode', val);
}
/* ✅ قراءة آمنة من التخزين: أي قيمة تالفة أو بصيغة قديمة تُتجاهل ولا توقف التطبيق */
function lsJSON(key, def, ok){
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return def;
    const v = JSON.parse(raw);
    if (ok && !ok(v)) { localStorage.removeItem(key); return def; }
    return v;
  } catch (e) { try { localStorage.removeItem(key); } catch (_) {} return def; }
}
const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
const isArr = Array.isArray;
/* ✅ نص العداد في الأذكار: «3 من 33» */
/* أرقام العدّادات: هندية في العربي، وإنجليزية في الإنجليزي */
function numL(n){ const en = typeof currentLang === "function" && currentLang() === "en"; return en ? String(n) : String(n).replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[d]); }
/* العدد مع المعدود بقواعد العربية: ١ صفحة، ٢ صفحتان، ٣–١٠ صفحات، ١١+ صفحة */
function arCount(n, one, two, few, many){
  n = Math.round(+n) || 0;
  if (n === 1) return one;
  if (n === 2) return two;
  const r = n % 100;
  return numL(n) + " " + (r >= 3 && r <= 10 ? few : many);
}
const arPages = (n, two) => arCount(n, "صفحة واحدة", two || "صفحتان", "صفحات", "صفحة");
const arDays = (n, two) => arCount(n, "يوم واحد", two || "يومان", "أيام", "يومًا");
function cntTxt(c, r){ return (typeof currentLang === "function" && currentLang() === "en") ? `${c} of ${r}` : `${numL(c)} من ${numL(r)}`; }
// ✅ تسجيل الراوتر مبكرًا: لو تعطل جزء لاحق تبقى أزرار الأقسام تعمل
window.addEventListener("hashchange", () => handleRoute());
/* العدد اختياري: بدون اختيار يستمر العدّ بلا نهاية مع اهتزاز خفيف عند كل ١٠٠ */
const TASBIH_COUNTS = [10, 33, 100, 500, 1000];
let max = parseInt(localStorage.getItem('max'), 10);
if (!TASBIH_COUNTS.includes(max)) max = null;
/* العدّاد الرقمي: بدون ذكر وبدون حد */
const FREE_COUNTER = "العدّاد الرقمي";
function curMax(){ return (currentZikr === FREE_COUNTER || !max) ? Infinity : max; }
function updateMaxUI(){
  document.querySelectorAll('#tasbeehUI .count-btn:not(.zikr-share-ic)').forEach(b => {
    const on = currentZikr !== FREE_COUNTER && Number(b.textContent.trim()) === max;
    b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const v = document.getElementById('tasbeeh');
  if (v) v.classList.toggle('free-mode', currentZikr === FREE_COUNTER);
}
/* ظل خفيف أسفل مربع الذكر إذا كان فيه تكملة تحت (يختفي عند الوصول للنهاية) */
function updateZikrFade(reset){
  const z = document.getElementById('zikrText'); if (!z) return;
  if (reset) z.scrollTop = 0;
  z.classList.toggle('has-more', z.scrollHeight - z.scrollTop - z.clientHeight > 4);
  if (!z.dataset.fadeOn) {
    z.dataset.fadeOn = "1";
    z.addEventListener('scroll', () => updateZikrFade(), { passive: true });
    window.addEventListener('resize', () => updateZikrFade());
  }
}
function tasbihEn(){
  const E = enTr(); const z = document.getElementById('zikrText'); if (!z) return;
  let el = document.getElementById('zikrTextEn');
  if (!E || !E.tasbih) { if (el) el.hidden = true; return; }
  if (!el) { el = document.createElement('div'); el.id = 'zikrTextEn'; el.className = 'zikr-en'; z.insertAdjacentElement('afterend', el); }
  const t = E.tasbih[currentZikr];
  el.innerHTML = ''; if (t) el.appendChild(enBlock(t[0], EN_SRC[t[1]] || t[1]));
  el.hidden = !t;
}
function setTouchCount(n){
  if (!touchCountEl) return;
  touchCountEl.innerText = numL(n);
  const L = String(n).length;
  touchCountEl.classList.toggle('len4', L === 4);
  touchCountEl.classList.toggle('len5', L >= 5);
}
let count = 0, currentZikr = '';
const today = new Date().toLocaleDateString('en-CA'); // ✅ تاريخ محلي وليس UTC
const stats = lsJSON('stats', {}, isObj);
let audioCtx = null;

/* ✅ DOM Cache */
const countEl = document.getElementById("count") || { innerText: "" }; // الرقم الصغير المكرر حُذف
const touchCountEl = document.getElementById("touchCount");

/* ✅ DOM Cache – أذكار الصلاة */
const prayerTouchCountEl = document.getElementById("prayerTouchCount");

/* ✅ DOM Cache – الصباح */
const morningTouchCountEl = document.getElementById("morningTouchCount");

/* ✅ DOM Cache – المساء */
const eveningTouchCountEl = document.getElementById("eveningTouchCount");

/* ✅ DOM Cache – النوم */
const sleepTouchCountEl = document.getElementById("sleepTouchCount");

   
    let currentMode = "none";   // none | tasbeeh | prayer
function setMode(mode){
  currentMode = mode || "none";
}

   let prayerIndex = 0;
let prayerCount = 0;
// ✅ متغيرات أذكار الصباح
let morningIndex = 0;
let morningCount = 0;
let eveningIndex = 0;
let eveningCount = 0;    
let sleepIndex = 0;
let sleepCount = 0;
    function handleMainTap() {
  tapFeedback();
  if (currentMode === "none") {
    playBeep(300, 0.1);
    return;
  }
  const actions = {
    tasbeeh: increment,
    prayer: handlePrayerTap,
    morning: handleMorningTap,
    evening: handleEveningTap,
    sleep: handleSleepTap
  };
  const mode = currentMode;
  actions[mode]?.();
  // ✅ حفظ موضع الأذكار بعد كل ضغطة
  if (typeof AZ !== "undefined" && AZ[mode] && currentMode === mode) saveAzkarPos(mode);
}
function notifyComplete(){
  if (completionMode === "vibrate" && navigator.vibrate) navigator.vibrate(200);
  if (completionMode === "sound") playBeep(800, 0.3);
}
/* المعوذات بعد الصلاة: ثلاث مرات بعد الفجر والمغرب، ومرة بعد باقي الصلوات (كما في حصن المسلم) */
function qulsRepeatNow(){
  try {
    const P = dayPrayerMins(); const d = new Date(); const m = d.getHours() * 60 + d.getMinutes();
    return (m >= P.Fajr && m < P.Dhuhr) || (m >= P.Maghrib && m < P.Isha) ? 3 : 1;
  } catch (e) { return 1; }
}
function applyQulsRepeat(){
  const r = qulsRepeatNow();
  azkarPrayer.forEach(z => { if (/قل هو الله احد|قل اعوذ برب الفلق|قل اعوذ برب الناس/.test(normalizeAr(z.text).replace(/\s+/g, " "))) z.repeat = r; });
}
applyQulsRepeat();
function showPrayerZikr(){
  if (!azkarPrayer.length) return;
  if (prayerIndex === 0 && prayerCount === 0) applyQulsRepeat();

  const z = azkarPrayer[prayerIndex];
  if (!z) return;

  prayerCount = 0;

  document.getElementById("prayerZikrBox").textContent = z.text; zikrSrc("prayer", z);

 prayerTouchCountEl.innerText = cntTxt(prayerCount, z.repeat);
  updateAzkarProgress("prayer", prayerIndex, prayerCount, azkarPrayer);
}
  function showMorningZikr(){
  if (!azkarMorning.length) return;

  const z = azkarMorning[morningIndex];
  if (!z) return;

  morningCount = 0;

  document.getElementById("morningZikrBox").textContent = z.text; zikrSrc("morning", z);

  morningTouchCountEl.innerText = cntTxt(morningCount, z.repeat);
  updateAzkarProgress("morning", morningIndex, morningCount, azkarMorning);
   
}
function showEveningZikr(){
  if (!azkarEvening.length) return;

  const z = azkarEvening[eveningIndex];
  if (!z) return;

  eveningCount = 0;

  document.getElementById("eveningZikrBox").textContent = z.text; zikrSrc("evening", z);

  eveningTouchCountEl.innerText = cntTxt(eveningCount, z.repeat);
  updateAzkarProgress("evening", eveningIndex, eveningCount, azkarEvening);
 
}

function showSleepZikr(){
  if (!azkarSleep.length) return;

  const z = azkarSleep[sleepIndex];
  if (!z) return;

  sleepCount = 0;

  document.getElementById("sleepZikrBox").textContent = z.text; zikrSrc("sleep", z);

 sleepTouchCountEl.innerText = cntTxt(sleepCount, z.repeat);
  updateAzkarProgress("sleep", sleepIndex, sleepCount, azkarSleep);
} 
  function handlePrayerTap() {
  const z = azkarPrayer[prayerIndex];
  prayerCount++;

  // ✅ مربع الذكر: نص فقط بدون عدّ
  document.getElementById("prayerZikrBox").textContent = z.text; zikrSrc("prayer", z);

  // ✅ العدّ يظهر فقط في زر التسبيح
  prayerTouchCountEl.innerText = cntTxt(prayerCount, z.repeat);
  updateAzkarProgress("prayer", prayerIndex, prayerCount, azkarPrayer);

  if (prayerCount < z.repeat) return;

  // 🔔 تنبيه الاكتمال
  notifyComplete();

  prayerIndex++;

  if (prayerIndex < azkarPrayer.length) {
    showPrayerZikr();
  } else {
    // ✅ انتهاء أذكار الصلاة
    document.getElementById("prayerZikrBox").style.display = "none";
    document.getElementById("prayerFinishMsg").classList.remove("hidden"); { const zs = document.getElementById("prayerZikrSrc"); if (zs) zs.hidden = true; }
    finishAzkarProgress("prayer");
    document.getElementById("prayerTouch").style.display = "none";
    setMode();
  }
}
function handleMorningTap(){
  const z = azkarMorning[morningIndex];
  morningCount++;

  // ✅ مربع الذكر: نص فقط بدون عدّ
  document.getElementById("morningZikrBox").textContent = z.text; zikrSrc("morning", z);

  // ✅ العدّ يظهر فقط في زر التسبيح
  morningTouchCountEl.innerText = cntTxt(morningCount, z.repeat);
  updateAzkarProgress("morning", morningIndex, morningCount, azkarMorning);

  if (morningCount < z.repeat) return;

  // 🔔 تنبيه الاكتمال
  notifyComplete();

  morningIndex++;

  if (morningIndex < azkarMorning.length) {
    showMorningZikr();
  } else {
    document.getElementById("morningZikrBox").style.display = "none";
    document.getElementById("morningFinishMsg").classList.remove("hidden"); { const zs = document.getElementById("morningZikrSrc"); if (zs) zs.hidden = true; }
    finishAzkarProgress("morning");
    document.getElementById("morningCounter").style.display = "none";
  setMode();
  }
}
function handleEveningTap(){
  const z = azkarEvening[eveningIndex];
  eveningCount++;

  document.getElementById("eveningZikrBox").textContent = z.text; zikrSrc("evening", z);

 eveningTouchCountEl.innerText = cntTxt(eveningCount, z.repeat);
  updateAzkarProgress("evening", eveningIndex, eveningCount, azkarEvening);

  if (eveningCount < z.repeat) return;

  // 🔔 تنبيه الاكتمال
  notifyComplete();

  eveningIndex++;

  if (eveningIndex < azkarEvening.length) {
    showEveningZikr();
  } else {
    document.getElementById("eveningZikrBox").style.display = "none";
    document.getElementById("eveningFinishMsg").classList.remove("hidden"); { const zs = document.getElementById("eveningZikrSrc"); if (zs) zs.hidden = true; }
    finishAzkarProgress("evening");
    document.getElementById("eveningCounter").style.display = "none";
   setMode();
  }
}
  function handleSleepTap(){
  const z = azkarSleep[sleepIndex];
  sleepCount++;

  // تحديث نص الذكر
  document.getElementById("sleepZikrBox").textContent = z.text; zikrSrc("sleep", z);

  // تحديث العداد
sleepTouchCountEl.innerText = cntTxt(sleepCount, z.repeat);
  updateAzkarProgress("sleep", sleepIndex, sleepCount, azkarSleep);


  if (sleepCount < z.repeat) return;

  // 🔔 تنبيه الاكتمال
  notifyComplete();

  sleepIndex++;

  if (sleepIndex < azkarSleep.length) {
    showSleepZikr();
  } else {
    document.getElementById("sleepZikrBox").style.display = "none";
    document.getElementById("sleepFinishMsg").classList.remove("hidden"); { const zs = document.getElementById("sleepZikrSrc"); if (zs) zs.hidden = true; }
    finishAzkarProgress("sleep");
    document.getElementById("sleepCounter").style.display = "none";
 setMode();
  }
}
    
function openPrayer(){
  setMode("prayer");

  prayerIndex = 0;
  prayerCount = 0;
  isHomeActive = false;

  document.getElementById("home").classList.add("hidden");

  document.querySelectorAll(".view").forEach(v => {
    v.classList.add("hidden");
    v.style.display = "none";
  });

  const page = document.getElementById("prayer");
  page.classList.remove("hidden");
  page.style.display = "block";

  document.getElementById("ayahBar").style.display = "none";

  // ✅ إعادة ضبط الواجهة
  document.getElementById("prayerFinishMsg").classList.add("hidden");
  document.getElementById("prayerTouch").style.display = "flex";

  const box = document.getElementById("prayerZikrBox");
  box.style.display = "block";
  box.textContent = "";

  // ✅ عرض الذكر الأول فورًا (أو الاستكمال من حيث توقف)
  showPrayerZikr();
  resumeAzkar("prayer");

  window.scrollTo({ top: 0 });
}
function openMorning(){
  setMode("morning");

  morningIndex = 0;
  morningCount = 0;
  isHomeActive = false;

  document.getElementById("home").classList.add("hidden");

  document.querySelectorAll(".view").forEach(v => {
    v.classList.add("hidden");
    v.style.display = "none";
  });

  const page = document.getElementById("morning");
  page.classList.remove("hidden");
  page.style.display = "block";

  document.getElementById("ayahBar").style.display = "none";

  // ✅ إعادة ضبط الواجهة
  document.getElementById("morningFinishMsg").classList.add("hidden");

  const box = document.getElementById("morningZikrBox");
  box.style.display = "block";
  box.textContent = "";

  document.getElementById("morningCounter").style.display = "flex";

  // ✅ عرض الذكر الأول فورًا (أو الاستكمال من حيث توقف)
  showMorningZikr();
  resumeAzkar("morning");

  window.scrollTo({top:0});
}
function openEvening(){
  setMode("evening");

  eveningIndex = 0;
  eveningCount = 0;
  isHomeActive = false;

  document.getElementById("home").classList.add("hidden");

  document.querySelectorAll(".view").forEach(v => {
    v.classList.add("hidden");
    v.style.display = "none";
  });

  const page = document.getElementById("evening");
  page.classList.remove("hidden");
  page.style.display = "block";

  document.getElementById("ayahBar").style.display = "none";

  // ✅ إعادة ضبط الواجهة
  document.getElementById("eveningFinishMsg").classList.add("hidden");

  const box = document.getElementById("eveningZikrBox");
  box.style.display = "block";
  box.textContent = "";

  document.getElementById("eveningCounter").style.display = "flex";

  // ✅ عرض الذكر الأول فورًا (أو الاستكمال من حيث توقف)
  showEveningZikr();
  resumeAzkar("evening");

  window.scrollTo({ top: 0 });
}
function openSleep(){
  setMode("sleep");

  sleepIndex = 0;
  sleepCount = 0;
  isHomeActive = false;

  document.getElementById("home").classList.add("hidden");

  document.querySelectorAll(".view").forEach(v => {
    v.classList.add("hidden");
    v.style.display = "none";
  });

  const page = document.getElementById("sleep");
  page.classList.remove("hidden");
  page.style.display = "block";

  document.getElementById("ayahBar").style.display = "none";

  // ✅ إعادة ضبط الواجهة
  document.getElementById("sleepFinishMsg").classList.add("hidden");

  const box = document.getElementById("sleepZikrBox");
  box.style.display = "block";
  box.textContent = "";

  document.getElementById("sleepCounter").style.display = "flex";

  // ✅ عرض الذكر الأول فورًا (أو الاستكمال من حيث توقف)
  showSleepZikr();
  resumeAzkar("sleep");

  window.scrollTo({ top: 0 });
}
    function playBeep(freq=600, duration=0.2){
  if (!audioCtx) audioCtx = new (window.AudioContext||window.webkitAudioContext)();
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type='sine';
  o.frequency.value=freq;
  g.gain.value=0.15;
  o.connect(g).connect(audioCtx.destination);
  o.start();
  o.stop(audioCtx.currentTime + duration);
}
function showAyahBar() {
  // ✅ آية ثابتة لا تتغير: سورة الأحزاب (41-42)
  const textEl = document.getElementById("ayahText");
  const labelEl = document.getElementById("ayahLabel");
  if (!textEl) return;
  if (labelEl) labelEl.textContent = "قال الله تعالى:";
  // كل آية في سطر (النص نفسه دون تغيير، فقط تقسيم الأسطر)
  textEl.textContent = "";
  ["﴿ يَا أَيُّهَا الَّذِينَ آمَنُوا اذْكُرُوا اللَّهَ ذِكْرًا كَثِيرًا ۝", "وَسَبِّحُوهُ بُكْرَةً وَأَصِيلًا ﴾"].forEach(t => {
    const l = document.createElement("span"); l.className = "ayah-line"; l.textContent = t; textEl.appendChild(l);
  });
  const ref = document.createElement("span");
  ref.className = "ayah-ref"; ref.textContent = "سورة الأحزاب: 41 - 42";
  textEl.appendChild(ref);
  textEl.classList.add("quran-text");
}
function setMax(v){
  // ✅ حماية: منع القيم غير الصحيحة
  if (v <= 0 || isNaN(v)) return;

  // الضغط على العدد المختار مرة ثانية يلغيه (عدّ مفتوح)
  max = (max === v) ? null : v;
  localStorage.setItem('max', max || 'open');

  updateMaxUI();
  tasbeehRing();

  playBeep(420);
}
/* حلقة التقدّم حول زر التسبيح */
function tasbeehRing(){
  const t = touchCountEl && touchCountEl.closest(".touch");
  if (!t) return;
  const c = Number(count) || 0, m = curMax();
  t.style.setProperty("--p", m === Infinity ? (c % 100) / 100 : Math.min(c / m, 1));
  // السبحة: «العدد / الهدف» تحت الرقم، وخط التقدّم أسفل الصفحة عند اختيار عدد فقط
  const pr = document.getElementById("tsbProg");
  if (pr && t.closest("#tasbeeh")) {
    const on = m !== Infinity && currentZikr && currentZikr !== FREE_COUNTER;
    pr.hidden = !on; if (on) pr.textContent = numL(c) + " / " + numL(m);
    t.classList.toggle("has-max", !!on);
  }
}
/* الذكر القديم «اللهم اغفر لي ولوالدي…» استُبدل بآية إبراهيم: ٤١؛ يُنقل عدّاده مرة واحدة */
try {
  const _o = "اللهم اغفر لي ولوالدي ولجميع المسلمين والمسلمات والمؤمنين والمؤمنات الأحياء منهم والأموات.", _n = "﴿رَبَّنَا اغفِر لى وَلِوٰلِدَىَّ وَلِلمُؤمِنينَ يَومَ يَقومُ الحِسابُ﴾";
  const v = localStorage.getItem(_o);
  if (v !== null) { if (localStorage.getItem(_n) === null) localStorage.setItem(_n, v); localStorage.removeItem(_o); }
} catch (e) {}
function changeZikr(){
  const s = document.getElementById('zikr');

  if (!s.value) {
    currentZikr = '';
    document.getElementById('zikrText').innerText = '';
    count = 0; setTouchCount(0); updateMaxUI(); tasbeehRing(); updateTsbBar();
    return;
  }

  currentZikr = s.value;
  count = parseInt(localStorage.getItem(currentZikr)) || 0;

  countEl.innerText = count;
  setTouchCount(count);
  document.getElementById('zikrText').innerText = currentZikr === FREE_COUNTER ? '' : currentZikr;
  try { tasbihEn(); } catch (e) {}
  updateZikrFade(true);
  updateMaxUI();
  tasbeehRing();
  updateTsbBar();
  requestAnimationFrame(() => { try { fitTsb(); } catch (e) {} });
}
/* مشاركة أذكار السبحة الجاهزة صورة (الذكر الخاص لا يُشارك) */
const TASBIH_SRC = {
  "لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير.": ["ذكر", "صحيح البخاري (3293) وصحيح مسلم (2691)"],
  "لا إله إلا الله وحده لا شريك له، الله أكبر كبيرًا، والحمد لله كثيرًا، سبحان الله رب العالمين، لا حول ولا قوة إلا بالله العزيز الحكيم.": ["ذكر", "صحيح مسلم (2696)"],
  "سبحان الله العظيم وبحمده.": ["ذكر", "رواه الترمذي (3464)"],
  "سبحان الله وبحمده.": ["ذكر", "صحيح البخاري (6405) وصحيح مسلم (2691)"],
  "سبحان الله العظيم، سبحان الله وبحمده.": ["ذكر", "صحيح البخاري (6406)"],
  "سبحان الله وبحمده، عدد خلقه، ورضا نفسه، وزنة عرشه، ومداد كلماته.": ["ذكر", "صحيح مسلم (2726)"],
  "سبحان الله والحمد لله ولا إله إلا الله والله أكبر.": ["ذكر", "صحيح مسلم (2137)"],

  "الحمد لله حمدًا كثيرًا طيبًا مباركًا فيه.": ["ذكر", "صحيح مسلم (600)"],
  "لا حول ولا قوة إلا بالله.": ["ذكر", "صحيح البخاري (6384) وصحيح مسلم (2704)"],
  "أستغفر الله العظيم الذي لا إله إلا هو الحي القيوم وأتوب إليه.": ["استغفار", "رواه الترمذي (3577)"],
  "﴿رَبَّنَا اغفِر لى وَلِوٰلِدَىَّ وَلِلمُؤمِنينَ يَومَ يَقومُ الحِسابُ﴾": ["دعاء من القرآن", "سورة إبراهيم: ٤١"],
  "اللهم ربنا آتنا في الدنيا حسنة وفي الآخرة حسنة وقنا عذاب النار.": ["دعاء", "صحيح البخاري (6389)"],
  "اللهم صل على محمد وعلى آل محمد كما صليت على آل إبراهيم وبارك على محمد وعلى آل محمد كما باركت على آل إبراهيم في العالمين إنك حميد مجيد.": ["الصلاة على النبي ﷺ", "صحيح مسلم (405)"],
  "اللهم صل على محمد وعلى آل محمد كما صليت على إبراهيم وعلى آل إبراهيم إنك حميد مجيد، اللهم بارك على محمد وعلى آل محمد كما باركت على إبراهيم وعلى آل إبراهيم إنك حميد مجيد.": ["الصلاة على النبي ﷺ", "صحيح البخاري (3370)"],
  "اللهم صل وسلم على نبينا محمد.": ["الصلاة على النبي ﷺ", ""]
};
/* فضل الذكر في صفحة السبحة: من الصحيحين بلفظه ورقمه (ما ليس له فضل مخصوص ثابت يبقى بلا فضل) */
const TASBIH_FADL = {
 "لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير.": [
  "«مَنْ قَالَ: لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، فِي يَوْمٍ مِائَةَ مَرَّةٍ، كَانَتْ لَهُ عَدْلَ عَشْرِ رِقَابٍ، وَكُتِبَتْ لَهُ مِائَةُ حَسَنَةٍ، وَمُحِيَتْ عَنْهُ مِائَةُ سَيِّئَةٍ، وَكَانَتْ لَهُ حِرْزًا مِنَ الشَّيْطَانِ يَوْمَهُ ذَلِكَ حَتَّى يُمْسِيَ».",
  "صحيح البخاري (3293) وصحيح مسلم (2691) — جزء من حديث"
 ],
 "سبحان الله وبحمده.": [
  "«مَنْ قَالَ: سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، فِي يَوْمٍ مِائَةَ مَرَّةٍ، حُطَّتْ خَطَايَاهُ، وَإِنْ كَانَتْ مِثْلَ زَبَدِ الْبَحْرِ».",
  "صحيح البخاري (6405) وصحيح مسلم (2691)، واللفظ للبخاري"
 ],
 "سبحان الله العظيم، سبحان الله وبحمده.": [
  "«كَلِمَتَانِ خَفِيفَتَانِ عَلَى اللِّسَانِ، ثَقِيلَتَانِ فِي الْمِيزَانِ، حَبِيبَتَانِ إِلَى الرَّحْمَنِ: سُبْحَانَ اللَّهِ الْعَظِيمِ، سُبْحَانَ اللَّهِ وَبِحَمْدِهِ».",
  "صحيح البخاري (6406)"
 ],
 "سبحان الله وبحمده، عدد خلقه، ورضا نفسه، وزنة عرشه، ومداد كلماته.": [
  "«لَقَدْ قُلْتُ بَعْدَكِ أَرْبَعَ كَلِمَاتٍ، ثَلَاثَ مَرَّاتٍ، لَوْ وُزِنَتْ بِمَا قُلْتِ مُنْذُ الْيَوْمِ لَوَزَنَتْهُنَّ».",
  "صحيح مسلم (2726) — جزء من حديث"
 ],
 "سبحان الله والحمد لله ولا إله إلا الله والله أكبر.": [
  ["«لَأَنْ أَقُولَ: سُبْحَانَ اللَّهِ، وَالْحَمْدُ لِلَّهِ، وَلَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ، أَحَبُّ إِلَيَّ مِمَّا طَلَعَتْ عَلَيْهِ الشَّمْسُ».", "صحيح مسلم (2695)"],
  ["«أَحَبُّ الْكَلَامِ إِلَى اللَّهِ أَرْبَعٌ: سُبْحَانَ اللَّهِ، وَالْحَمْدُ لِلَّهِ، وَلَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ، لَا يَضُرُّكَ بِأَيِّهِنَّ بَدَأْتَ».", "صحيح مسلم (2137) — جزء من حديث"],
  ["«يُصْبِحُ عَلَى كُلِّ سُلَامَى مِنْ أَحَدِكُمْ صَدَقَةٌ: فَكُلُّ تَسْبِيحَةٍ صَدَقَةٌ، وَكُلُّ تَحْمِيدَةٍ صَدَقَةٌ، وَكُلُّ تَهْلِيلَةٍ صَدَقَةٌ، وَكُلُّ تَكْبِيرَةٍ صَدَقَةٌ».", "صحيح مسلم (720) — جزء من حديث"],
  ["«إِنَّ بِكُلِّ تَسْبِيحَةٍ صَدَقَةً، وَكُلِّ تَكْبِيرَةٍ صَدَقَةً، وَكُلِّ تَحْمِيدَةٍ صَدَقَةً، وَكُلِّ تَهْلِيلَةٍ صَدَقَةً».", "صحيح مسلم (1006) — جزء من حديث"]
 ],
 "الحمد لله حمدًا كثيرًا طيبًا مباركًا فيه.": [
  "«لَقَدْ رَأَيْتُ اثْنَيْ عَشَرَ مَلَكًا يَبْتَدِرُونَهَا، أَيُّهُمْ يَرْفَعُهَا».",
  "صحيح مسلم (600) — جزء من حديث"
 ],
 "لا حول ولا قوة إلا بالله.": [
  "«قُلْ: لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ، فَإِنَّهَا كَنْزٌ مِنْ كُنُوزِ الْجَنَّةِ».",
  "صحيح البخاري (6384) — جزء من حديث"
 ],
 "اللهم ربنا آتنا في الدنيا حسنة وفي الآخرة حسنة وقنا عذاب النار.": [
  "كَانَ أَكْثَرُ دُعَاءِ النَّبِيِّ ﷺ: «اللَّهُمَّ رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً، وَفِي الْآخِرَةِ حَسَنَةً، وَقِنَا عَذَابَ النَّارِ».",
  "صحيح البخاري (6389)"
 ],
 "اللهم صل على محمد وعلى آل محمد كما صليت على آل إبراهيم وبارك على محمد وعلى آل محمد كما باركت على آل إبراهيم في العالمين إنك حميد مجيد.": [
  "«مَنْ صَلَّى عَلَيَّ وَاحِدَةً، صَلَّى اللَّهُ عَلَيْهِ عَشْرًا».",
  "صحيح مسلم (408)"
 ],
 "اللهم صل على محمد وعلى آل محمد كما صليت على إبراهيم وعلى آل إبراهيم إنك حميد مجيد، اللهم بارك على محمد وعلى آل محمد كما باركت على إبراهيم وعلى آل إبراهيم إنك حميد مجيد.": [
  "«مَنْ صَلَّى عَلَيَّ وَاحِدَةً، صَلَّى اللَّهُ عَلَيْهِ عَشْرًا».",
  "صحيح مسلم (408)"
 ],
 "اللهم صل وسلم على نبينا محمد.": [
  "«مَنْ صَلَّى عَلَيَّ وَاحِدَةً، صَلَّى اللَّهُ عَلَيْهِ عَشْرًا».",
  "صحيح مسلم (408)"
 ]
};
/* قائمة أحاديث الفضل لذكر ما: [[النص، المصدر], ...] */
function zikrFadlList(v){
  const f = TASBIH_FADL[v];
  if (!f) return [];
  return Array.isArray(f[0]) ? f : [f];
}
let zikrFadlIdx = 0;
function updateZikrFadl(){
  const sel = document.getElementById("zikr"), box = document.getElementById("zikrFadl");
  if (!sel || !box) return;
  const opt = sel.options[sel.selectedIndex];
  const list = opt && sel.value && !opt.dataset.custom ? zikrFadlList(sel.value) : [];
  box.hidden = !list.length;
  zikrFadlIdx = 0;
  if (!list.length) return;
  const track = box.querySelector(".zf-track"), dots = box.querySelector(".zf-dots"), cnt = box.querySelector(".zf-count");
  track.innerHTML = ""; dots.innerHTML = "";
  list.forEach(([t, src], i) => {
    const sl = document.createElement("div");
    sl.className = "zf-slide"; sl.setAttribute("role", "group");
    sl.setAttribute("aria-label", "الحديث " + toArabicDigits(i + 1) + " من " + toArabicDigits(list.length));
    const p = document.createElement("p"); p.className = "zf-text"; p.textContent = t;
    const s = document.createElement("div"); s.className = "zf-src"; s.textContent = src;
    sl.append(p, s); track.appendChild(sl);
    if (list.length > 1) {
      const d = document.createElement("button");
      d.type = "button"; d.className = "zf-dot"; d.setAttribute("role", "tab");
      d.setAttribute("aria-label", "الحديث " + toArabicDigits(i + 1));
      d.onclick = () => sl.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
      dots.appendChild(d);
    }
  });
  box.classList.toggle("multi", list.length > 1);
  const mark = i => {
    zikrFadlIdx = i;
    dots.querySelectorAll(".zf-dot").forEach((d, k) => { d.classList.toggle("on", k === i); d.setAttribute("aria-selected", String(k === i)); });
    cnt.textContent = list.length > 1 ? toArabicDigits(i + 1) + " من " + toArabicDigits(list.length) : "";
  };
  mark(0);
  track.scrollLeft = 0;
  track.onscroll = () => {
    const w = track.clientWidth || 1;
    const i = Math.min(list.length - 1, Math.round(Math.abs(track.scrollLeft) / w));
    if (i !== zikrFadlIdx) mark(i);
  };
}
function updateZikrShareBtn(){
  const sel = document.getElementById("zikr"), b = document.getElementById("zikrShareBtn");
  if (!sel || !b) return;
  const opt = sel.options[sel.selectedIndex];
  b.hidden = !(opt && sel.value && !opt.dataset.custom && TASBIH_SRC[sel.value]);
}
function shareTasbihZikr(){
  const sel = document.getElementById("zikr");
  const opt = sel && sel.options[sel.selectedIndex];
  if (!opt || opt.dataset.custom) return;
  const m = TASBIH_SRC[sel.value]; if (!m) return;
  // بطاقة السبحة: الذكر وحده في الوسط، ثم المصدر بخط صغير (بلا عنوان)
  const fl = zikrFadlList(sel.value);
  shareCardImage({ kind: "dua", head: "", text: sel.value, source: m[1], fadlOpt: fl.length ? fl[Math.min(zikrFadlIdx, fl.length - 1)] : null });
}


function increment(){

  // ✅ منع التسبيح بدون اختيار ذكر

if (!currentZikr || currentZikr.trim() === '') {
  showToast("اختر الذكر أولًا");
  return;
}
  try { ensureTsbDay(); } catch (e) {}
  count++;
  localStorage.setItem(currentZikr, count);
  countEl.innerText = count;
  setTouchCount(count);
  tasbeehRing();
  const max = curMax();

  // ✅ تحديث إحصائيات اليوم (من الفجر إلى الفجر)
  const dk = ensureTsbDay();
  if (!stats[dk]) stats[dk] = {};
  stats[dk][currentZikr] = (stats[dk][currentZikr] || 0) + 1;
  addHistory();
  localStorage.setItem('stats', JSON.stringify(stats));
  updateZikrToday();

  // 📳 اهتزاز قصير عند كل ٣٣ في عدّ المائة
  if (max === Infinity) {
    // عدّ مفتوح: تنبيه خفيف عند كل ١٠٠ ثم يكمل
    if (count % 100 === 0) {
      if (completionMode === 'vibrate' && navigator.vibrate) navigator.vibrate(120);
      if (completionMode === 'sound') playBeep(660, 0.15);
    }
    return;
  }
  if (completionMode === 'vibrate' && navigator.vibrate && Number(max) >= 99 && count % 33 === 0 && count < Number(max)) {
    navigator.vibrate(60);
  }

  // ✅ عند الوصول للحد
if (count >= Number(max)) {

  if (completionMode === 'vibrate' && navigator.vibrate) {
    navigator.vibrate(300);
  }

  if (completionMode === 'sound') {
    playBeep(800, 0.4);
  }

  // تبدأ الدورة الجديدة فورًا (فلا تضيع ضغطة سريعة بعد الإكمال)، ويبقى الرقم المكتمل ظاهرًا لحظة
  count = 0;
  localStorage.setItem(currentZikr, 0);
  setTimeout(() => {
    if (count !== 0) return; // ضغط المستخدم أثناء اللحظة: العدّاد يعرض الدورة الجديدة أصلًا
    countEl.innerText = 0;
    setTouchCount(0);
    touchCountEl.closest(".touch").style.setProperty("--p", 0);
  }, 300);

}
}
function clearCount(){

  /* ✅ مسح إحصائيات اليوم */
  localStorage.removeItem('stats');
localStorage.removeItem('lastStatsDay');

  // ✅ مسح الذاكرة فورًا
  for (let k in stats) delete stats[k];

  /* ✅ مسح العدّادات */
  const select = document.getElementById('zikr');
  Array.from(select.options).forEach(opt=>{
    if(opt.value && opt.value.trim()!==''){
      localStorage.removeItem(opt.value);
    }
  });

  count = 0;
  // يبقى الذكر المختار (ومنه العدّاد الرقمي) كما هو، ويبدأ العدّ والدائرة من الصفر دون اختياره من جديد
  const keep = currentZikr && Array.from(select.options).some(o => o.value === currentZikr) ? currentZikr : '';
  currentZikr = keep;
  select.value = keep;
  if (keep) { changeZikr(); }
  else {
    document.getElementById('zikrText').innerText = '';
    updateZikrShareBtn(); updateZikrFadl();
    countEl.innerText = '0';
    touchCountEl.innerText = '0';
    try { setTouchCount(0); tasbeehRing(); } catch (e) {}
  }
  showStats();
}


function showStats(){
  renderWeekly();
  const el = document.getElementById('tasbeehStats');
  const totalEl = document.getElementById('todayTotal');
  if (!el || !totalEl) { try { updateZikrToday(); } catch (e) {} return; }
  const todayStats = stats[today] || {};

  // لا توجد إحصائيات
  if (!Object.keys(todayStats).length) {
    totalEl.style.display = 'none';
    el.innerHTML = `
      <div class="stat-card" style="text-align:center; opacity:.75;">
        📿 لا توجد إحصائيات اليوم
      </div>`;
    return;
  }

  let html = '';
  let total = 0;

  for (let z in todayStats) {
    total += todayStats[z];
    html += `
      <div class="stat-card">
        <div class="stat-title">${z}</div>
        <div class="stat-count">🔁 ${todayStats[z]} مرة</div>
      </div>
    `;
  }

  totalEl.style.display = 'block';
  totalEl.innerHTML = `📿 إجمالي الأذكار اليوم: <strong>${total}</strong> مرة`;

  el.innerHTML = html;
}  


function setFontSize(size){
  let base, title, small;

  switch(size){
    case "small":
      base = "14px";
      title = "20px";
      small = "12px";
      break;

    case "large":
      base = "18px";
      title = "26px";
      small = "16px";
      break;

    case "xlarge":
      base = "21px";
      title = "29px";
      small = "18px";
      break;

    default: // medium
      base = "16px";
      title = "22px";
      small = "14px";
  }

  document.documentElement.style.setProperty("--font-base", base);
  document.documentElement.style.setProperty("--font-title", title);
  document.documentElement.style.setProperty("--font-small", small);

  localStorage.setItem("fontSize", size);
}  


function appInit(){
 try {

  /* ✅ التحقق من يوم جديد */
  try { ensureTsbDay(); } catch (e) {}

  /* ✅ المظهر */
  applyTheme();
  const themeSel = document.getElementById("themeMode");
  if (themeSel) themeSel.value = getThemeMode();

  /* ✅ الأذكار الخاصة */
  loadCustomZikr();
  try { updateZikrShareBtn(); updateZikrFadl(); } catch (e) {}

  /* ✅ تهيئة القيم الأساسية */
  updateMaxUI();
  showAyahBar();

  /* ✅ مزامنة تنبيه الاكتمال */
  const savedMode = localStorage.getItem('completionMode') || 'vibrate';
  const modeSelect = document.getElementById('completionMode');
  if (modeSelect) {
    modeSelect.value = savedMode;
  }

  /* =========================
     ✅ تهيئة حجم الخط
     ========================= */
  const savedFont = localStorage.getItem("fontSize") || "medium";
  const fontSelect = document.getElementById("fontSize");

  if (fontSelect){
    fontSelect.value = savedFont;
  }

  setFontSize(savedFont);

  const tapSel = document.getElementById("tapVibrate");
  if (tapSel) tapSel.value = tapVibrate;
} catch (e) { console.error(e); }
handleRoute(); // ✅ تفعيل الراوتر عند تحميل الصفحة

}
/* التهيئة فور جاهزية الصفحة دون انتظار تحميل كل الصور والملفات، ثم إظهارها مكتملة */
let appInited = false;
function appBoot(){
  if (appInited) return; appInited = true;
  try { appInit(); } catch (e) { console.error(e); }
  requestAnimationFrame(() => document.documentElement.classList.remove("booting"));
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", appBoot); else appBoot();



function duaJump(id) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}
function duaItem(d, type, head, quran) {
  const li = document.createElement("li");
  if (d.occ) { const o = document.createElement("div"); o.className = "dua-occ"; o.textContent = d.occ; li.appendChild(o); }
  const p = document.createElement("div");
  if (quran) p.className = "qdua-text";
  p.textContent = d.text;
  li.appendChild(p);
  if (d.note) { const nt = document.createElement("div"); nt.className = "dua-note"; nt.textContent = d.note; li.appendChild(nt); }
  if (d.source) { const src = document.createElement("small"); src.className = "dua-source"; src.textContent = /^سورة /.test(d.source) ? tr(d.source) : d.source; if (src.textContent !== d.source) src.dir = "ltr"; li.appendChild(src); }
  const hisnT = /^حصن المسلم/.test(type) ? (type.split(" · ")[1] || "") : null;
  const full = hisnT !== null
    ? (hisnT ? hisnT + "\n\n" : "") + (d.occ ? d.occ + ":\n" : "") + d.text + (d.source ? "\n\n" + d.source : "") + "\n" + HISN_BOOK   // نص الذكر ثم مصدره من هامش الكتاب ثم الكتاب
    : (d.occ ? d.occ + ":\n" : "") + d.text + (d.source ? "\n\n" + d.source : "");
  li.append(makeStar({ text: d.text, source: d.source || "", type }), makeImgBtn({ kind: "dua", head, text: d.text, source: d.source || "", quran: !!quran }));
  li.onclick = () => handleDuaCopy(full, /^حصن المسلم/.test(type) ? "حصن المسلم" : "دعاء");
  return li;
}
const HISN_IC = [[/الاستيقاظ/,"alarm-clock"],[/الخلاء|الوضوء/,"droplets"],[/المسجد|الأذان|الاستفتاح|الركوع|السجود|التشهد|السلام من الصلاة|قبل السلام|الاستخارة/,"prayer"],[/الصلاة على النبي/,"dua"],
  [/الرؤيا|الفزع/,"sleep"],[/الدين/,"key"],[/المريض|وجع|مصيبة|الميت|التعزية|القبور/,"heart-pulse"],[/الأولاد/,"baby"],[/الريح/,"wind"],[/المطر|الاستسقاء|الاستصحاء/,"cloud-rain"],
  [/الطعام|الصائم|سقاه|الثمر|ماله/,"utensils"],[/العطاس|التعجب/,"smile"],[/الزوجة/,"heart"],[/السفر|المسافر|منزل/,"plane"],[/السلام|سببته|مدح/,"message-circle"],[/الديك/,"bell"],
  [/المحرم|الركن|الصفا|المشعر|الجمار/,"landmark"],[/الاستغفار/,"repeat"],[/التسبيح/,"tasbeeh"],[/الآداب/,"book-heart"],[/الهم|الكرب|العدو|خاف|الشك|الوسوسة|الشيطان|الغضب|الدجال|يرضاه/,"shield"]];
function hisnIcon(t){ for (const [re, ic] of HISN_IC) if (re.test(t)) return ic; return "hisn"; }
function hisnItemsList(items, title, ci){
  const ul = document.createElement("ul"); ul.className = "dua-list dl-hisn";
  const E = enTr();
  items.forEach(d => {
    const li = duaItem({ occ: d.occ, text: d.text, source: (d.src || []).join(" "), note: d.count > 1 ? "التكرار: " + d.count : "" }, "حصن المسلم" + (title ? " · " + title : ""), "حصن المسلم" + (title ? " · " + title : ""));
    if (E && ci != null && E.hisn[ci]) {
      const t = E.hisn[ci][hisnMuslim[ci].items.indexOf(d)];
      if (t) { const tx = li.querySelector(":scope > div:not(.dua-occ):not(.dua-note)"); if (tx) tx.after(enBlock(t, EN_SRC.H)); else li.appendChild(enBlock(t, EN_SRC.H)); }
    }
    ul.appendChild(li);
  });
  return ul;
}
function hisnShowGrid(){
  document.getElementById("hisnGrid").classList.remove("hidden");
  document.getElementById("hisnChapter").classList.add("hidden");
  const q = document.getElementById("hisnSearch"); if (q) q.value = "";
}
/* عنوان الباب: بالإنجليزية في الواجهة الإنجليزية، ونص الأذكار يبقى بالعربية */
function hisnTitle(i){
  const ch = hisnMuslim[i];
  if (typeof currentLang === "function" && currentLang() === "en" && typeof hisnTitlesEn !== "undefined" && hisnTitlesEn[i])
    return (i ? i + ". " : "") + hisnTitlesEn[i];
  return ch ? ch.title : "";
}
function hisnOpenChapter(i){
  const ch = hisnMuslim[i]; if (!ch) return;
  const box = document.getElementById("hisnContent");
  box.innerHTML = "";
  const h = document.createElement("h3"); h.className = "dua-group-title"; h.textContent = hisnTitle(i);
  if (hisnTitle(i) !== ch.title) { h.dir = "ltr"; h.style.textAlign = "left"; }
  box.append(h, hisnItemsList(ch.items, ch.title, i));
  document.getElementById("hisnGrid").classList.add("hidden");
  document.getElementById("hisnChapter").classList.remove("hidden");
  pageTop();
}
function hisnSearchRun(q){
  const nq = normalizeAr(q || "");
  if (nq.length < 2) { hisnShowGrid(); return; }
  const box = document.getElementById("hisnContent"); box.innerHTML = "";
  let n = 0;
  hisnMuslim.forEach((ch, ci) => {
    const hitT = normalizeAr(ch.title).includes(nq) || (typeof hisnTitlesEn !== "undefined" && String(hisnTitlesEn[ci] || "").toLowerCase().includes(String(q).trim().toLowerCase()));
    const items = ch.items.filter(d => hitT || normalizeAr(d.text).includes(nq));
    if (!items.length) return;
    n += items.length;
    const h = document.createElement("h3"); h.className = "dua-group-title"; h.textContent = hisnTitle(ci);
    if (hisnTitle(ci) !== ch.title) { h.dir = "ltr"; h.style.textAlign = "left"; }
    box.append(h, hisnItemsList(items, ch.title, ci));
  });
  if (!n) box.innerHTML = '<div class="empty-state">لا توجد نتائج. جرّبي كلمة أخرى مثل: سفر، مطر، مريض.</div>';
  document.getElementById("hisnGrid").classList.add("hidden");
  document.getElementById("hisnChapter").classList.remove("hidden");
}
/* حصن المسلم في ملف مستقل: يُحمَّل عند فتح القسم أو البحث، ومحفوظ في الجهاز للعمل دون إنترنت */
let hisnLoad = null;
function ensureHisn(){
  if (typeof hisnMuslim !== "undefined") return Promise.resolve();
  if (!hisnLoad) hisnLoad = loadScriptOnce("js/hisn.js").then(() => { searchIndex = null; searchVocab = null; })
    .catch(e => { hisnLoad = null; throw e; });
  return hisnLoad;
}
function renderHisn() {
  const grid = document.getElementById("hisnGrid");
  if (!grid || grid.dataset.done || typeof hisnMuslim === "undefined") return;
  grid.innerHTML = "";
  hisnMuslim.forEach((ch, i) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "hisn-tile";
    b.innerHTML = '<span class="ht-t"></span>';
    b.querySelector(".ht-t").textContent = hisnTitle(i);
    if (hisnTitle(i) !== ch.title) { b.querySelector(".ht-t").dir = "ltr"; b.querySelector(".ht-t").lang = "en"; }
    b.onclick = () => hisnOpenChapter(i);
    grid.appendChild(b);
  });
  if (typeof fillIcons === "function") try { fillIcons(grid); } catch (e) {}
  const q = document.getElementById("hisnSearch");
  if (q && !q.dataset.on) { q.dataset.on = "1"; let t; q.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => hisnSearchRun(q.value), 200); }); }
  grid.dataset.done = "1";
}
function renderDuaPage() {
  const container = document.getElementById("duaContent");
  if (!container || container.dataset.done) return;
  container.innerHTML = "";
  const secHead = (t, id, sub, cls) => { const s = document.createElement("h3"); s.className = "fadail-sec dua-sec " + (cls || ""); s.textContent = t; if (id) s.id = id; if (sub) { const sm = document.createElement("small"); sm.className = "dua-sec-sub"; sm.textContent = sub; s.appendChild(sm); } return s; };
  const grpHead = t => { const h = document.createElement("h3"); h.className = "dua-group-title"; h.textContent = (typeof tr === "function" ? tr(t) : t); return h; };   // العنوان يُترجم في الواجهة الإنجليزية
  const item = (d, type, head, quran) => duaItem(d, type, head, quran);
  // 1) القرآن الكريم (مرتبة حسب الموضوع بلا عناوين فرعية)
  container.appendChild(secHead("أدعية من القرآن الكريم", "duaSecQuran", "", "sec-quran"));
  const ul = document.createElement("ul"); ul.className = "dua-list quran-dua dl-quran";
  const E = enTr();
  const addEn = (li, blk) => { const tx = li.querySelector(":scope > div:not(.dua-occ):not(.dua-note)"); if (tx) tx.after(blk); else li.appendChild(blk); };
  quranDua.forEach((d, i) => { const li = item(d, "الدعاء من القرآن", "دعاء من القرآن الكريم", true);
    const q = E && E.quran && E.quran[i]; if (q) addEn(li, enBlock(q[0], EN_SRC.Q, q[2] ? "Translation of the full verse" : false, q[1]));
    ul.appendChild(li); });
  container.appendChild(ul);
  // 2) السنة النبوية: الصحيحان فقط
  container.appendChild(secHead("أدعية من السنة النبوية", "duaSecSunnah", "من صحيح البخاري وصحيح مسلم", "sec-sunnah"));
  sunnahDua.forEach((group, gi) => {
    const h = grpHead(group.title);
    const list = document.createElement("ul");
    list.className = "dua-list dl-sunnah";
    group.items.forEach((d, n) => { const li = item(d, "الدعاء من السنة", "دعاء من السنة النبوية");
      const t = E && E.sunnah && E.sunnah[gi + ":" + n]; if (t) addEn(li, enBlock(t[0], EN_SRC[t[2]], t[1] === 1));
      list.appendChild(li); });
    container.append(h, list);
  });
  // (قسم «جوامع الدعاء» حُذف: الأدعية النبوية من البخاري ومسلم فقط)
  container.dataset.done = "1";
  if (typeof iconizeAll === "function") try { iconizeAll(container); } catch (e) {}
}

function pageTop(){
  const go = () => { try { window.scrollTo({ top: 0, left: 0, behavior: "instant" }); } catch (e) { window.scrollTo(0, 0); } };
  go(); requestAnimationFrame(go);
  // بعض الصفحات تكتمل بعد لحظة (خطوط/ارتفاعات): نتأكد مرة أخيرة ما لم يمرّر المستخدم بنفسه
  const y0 = Date.now(); let touched = false;
  const mark = () => { touched = true; };
  window.addEventListener("touchstart", mark, { once: true, passive: true });
  window.addEventListener("wheel", mark, { once: true, passive: true });
  setTimeout(() => { if (!touched && Date.now() - y0 < 400) go(); window.removeEventListener("touchstart", mark); window.removeEventListener("wheel", mark); }, 160);
}
function openView(id) {
  if (id === "sunnahDua" || id === "jawamiDua") id = "dua";
// ✅ مزامنة الرابط مع الصفحة
  if (location.hash.replace("#", "") !== id && !(id === "bukhari" && location.hash.startsWith("#bukhari-"))) {
    location.hash = id;
  }
  // ✅ تحديد الوضع الصحيح
const validModes = ["tasbeeh", "prayer", "morning", "evening", "sleep"];
setMode(validModes.includes(id) ? id : "none");
 // ✅ باقي الصفحات الخاصة (الصلاة، الصباح، المساء، النوم)
// ✅ تتحكم بالـ mode من دوالها الخاصة (openPrayer / openMorning ...)

  isHomeActive = false;

  if (id !== "prayersTime" && prayerTimer) {
    clearInterval(prayerTimer);
    prayerTimer = null;
  }

  if (ayahTimer) {
    clearTimeout(ayahTimer);
    ayahTimer = null;
  }

  const ayahBar = document.getElementById("ayahBar");
  if (ayahBar) ayahBar.style.display = "none";

  document.getElementById("home")?.classList.add("hidden");

  document.querySelectorAll(".view").forEach(v => {
    v.classList.add("hidden");
    v.style.display = "none";
  });

 const page = document.getElementById(id);
if (!page) return;

// ✅ الحارس الصحيح في مشروعك

page.classList.remove("hidden");
page.style.display = page.classList.contains("dashboard") ? "grid" : "block";

// ✅ كل صفحة تُفتح من بدايتها (يلغي قفز المتصفح إلى عنصر الرابط # أسفل الشريط العلوي)
pageTop();

 // ✅ تحميل جوامع الدعاء عند فتح الصفحة
  if (id === "dua") {
    renderDuaPage();
  }
  if (id === "search") {
    setTimeout(() => document.getElementById("homeSearch")?.focus(), 80);
  }
  if (id === "hadith" && typeof fillHubCounts === "function") fillHubCounts();
  if (typeof HUB_FIT !== "undefined" && HUB_FIT.includes(id)) { requestAnimationFrame(() => hubFit(id)); setTimeout(() => hubFit(id), 250); }
  if (id === "bukhari" && !location.hash.startsWith("#bukhari-")) { renderBukhari(); bkShowGrid(true); }
  if (id === "hisn") {
    ensureHisn().then(() => { renderHisn(); hisnShowGrid(); })
      .catch(() => showToast("تعذّر تحميل حصن المسلم، تحقّق من الاتصال"));
  }
  if (id === "favorites") {
    renderFavorites();
  }
  if (id === "tasbeeh") { try { ensureTsbDay(); } catch (e) {} try { selectZikr(FREE_COUNTER); } catch (e) {} setTimeout(() => { try { updateZikrFade(); } catch (e) {} }, 60); }
  if (id === "quran") {
    renderMushafHome();
  }
if (id === "names") {
  renderAsmaCards();
}

if (id === "asma2") {
  loadAsma2();
}
  if (RESUME_VIEWS[id]) setTimeout(() => showResume(id), 80);
  /* ⚙️ الإعدادات */
  if (id === "settings") {
    renderCalendarToday();
    try { updateMushafOfflineInfo(); } catch (e) {}
    try { applyMushafModeUI(); } catch (e) {}
    try { renderAudioDlInfo(); } catch (e) {}
    try { renderInstallCard(); } catch (e) {}
    try { renderBackupInfo(); } catch (e) {}
    const lm = document.getElementById("langMode"); if (lm && typeof currentLang === "function") lm.value = currentLang();

  setMode("none");

  const completion = document.getElementById("completionMode");
  const font = document.getElementById("fontSize");

  const themeSel = document.getElementById("themeMode");
  if (themeSel) themeSel.value = getThemeMode();

  if (completion) {
    completion.value =
      localStorage.getItem("completionMode") || "vibrate";
  }

  if (font) {
    const savedFont = localStorage.getItem("fontSize") || "medium";
    font.value = savedFont;
    setFontSize(savedFont); // ✅ مهم
  }
}

  /* 🕰️ مواقيت الصلاة */
 if (id === "prayersTime") {

  setMode("none");

  const status = document.getElementById("locationStatus");
  const box = document.getElementById("prayerTimesBox");
  const nextBox = document.getElementById("nextPrayerBox");

  if (nextBox) nextBox.style.display = "none";
  getPrayerTimes();
}
}
function backHome() {
// ✅ العودة إلى رابط الصفحة الرئيسية
  if (location.hash !== "#home") {
    location.hash = "home";
  }

  setMode();

  if (prayerTimer) { clearInterval(prayerTimer); prayerTimer = null; }

  if (ayahTimer) {
    clearTimeout(ayahTimer);
    ayahTimer = null;
  }

  document.querySelectorAll(".view").forEach(v => {
    v.classList.add("hidden");
    v.style.display = "none";
  });

  const home = document.getElementById("home");
  if (home) {
    home.classList.remove("hidden");
    home.style.display = "grid";
  }

  const ayahBar = document.getElementById("ayahBar");
  if (ayahBar) ayahBar.style.display = "block";

  isHomeActive = true;
  renderSmartCard();
  try { renderOccasionBar(); renderDailyHadith(); renderResumeCard(); renderInstallCard(); markAzkarDone(); } catch (e) {}
  showAyahBar();

  pageTop();
}

function backLibrary(){
  navigate("library");
}

// ✅ أذكار الصلاة (كاملة كما زوّدتِني بها)


// ✅ أذكار الصباح



/* =========================
   📖 بيانات أسماء الله الحسنى (مثال)
   ========================= */



/* =========================================================
   🆕 تقدّم الأذكار
   ========================================================= */

/* =========================================================
   🆕 حفظ موضع الأذكار + التراجع
   ========================================================= */
const AZ = {
  prayer:  { get list(){return azkarPrayer;},  get i(){return prayerIndex;},  set i(v){prayerIndex=v;},  get c(){return prayerCount;},  set c(v){prayerCount=v;},  open:()=>openPrayer() },
  morning: { get list(){return azkarMorning;}, get i(){return morningIndex;}, set i(v){morningIndex=v;}, get c(){return morningCount;}, set c(v){morningCount=v;}, open:()=>openMorning() },
  evening: { get list(){return azkarEvening;}, get i(){return eveningIndex;}, set i(v){eveningIndex=v;}, get c(){return eveningCount;}, set c(v){eveningCount=v;}, open:()=>openEvening() },
  sleep:   { get list(){return azkarSleep;},   get i(){return sleepIndex;},   set i(v){sleepIndex=v;},   get c(){return sleepCount;},   set c(v){sleepCount=v;},   open:()=>openSleep() }
};
function localDayKey(){ return new Date().toLocaleDateString("en-CA"); }

function saveAzkarPos(key){
  const st = AZ[key];
  try{
    localStorage.setItem("azkarPos_" + key,
      JSON.stringify({ i: st.i, c: st.c, d: localDayKey(), t: String((st.list[st.i] || {}).text || "").slice(0, 24) }));
  }catch(e){}
}
function clearAzkarPos(key){
  try{ localStorage.removeItem("azkarPos_" + key); }catch(e){}
}

/* المصدر تحت الذكر كما في حصن المسلم (يُضغط لعرضه كاملًا) */
/* 🌐 الترجمة الإنجليزية (الواجهة الإنجليزية فقط): تحت النص العربي، مع اسم المصدر */
function enTr(){ return (typeof EN_TRANS !== "undefined" && typeof currentLang === "function" && currentLang() === "en") ? EN_TRANS : null; }
const EN_SRC = { B: "Sahih al-Bukhari, trans. Muhammad Muhsin Khan", M: "Sahih Muslim, trans. Abdul Hamid Siddiqui", H: "Fortress of the Muslim (Osoul Foundation, 2025)", Q: "Rowwad Translation Center, QuranEnc.com (v1.0.22)" };
function enBlock(text, src, full, notes){
  const d = document.createElement("div"); d.className = "en-trans"; d.dir = "ltr"; d.lang = "en"; d.setAttribute("data-noi18n", "");
  if (full) { const f = document.createElement("div"); f.className = "en-full"; f.textContent = typeof full === "string" ? full : "Translation of the full hadith"; d.appendChild(f); }
  // ترجمة القرآن: الحواشي تأتي بعد سطر جديد في النص نفسه أو في notes
  let main = String(text || ""); if (!notes && main.includes("\n")) { const k = main.indexOf("\n"); notes = main.slice(k + 1); main = main.slice(0, k); }
  const t = document.createElement("div"); t.className = "en-text"; t.textContent = main; d.appendChild(t);
  if (notes) { const nt = document.createElement("div"); nt.className = "en-notes"; nt.textContent = notes; d.appendChild(nt); }
  if (src) { const s = document.createElement("div"); s.className = "en-src"; s.textContent = src; d.appendChild(s); }
  return d;
}
let _enHadMap = null;
function enHadithByText(text){
  const E = enTr(); if (!E) return null;
  if (!_enHadMap) {
    _enHadMap = new Map();
    HSRC()
      .forEach(([pg, cats]) => cats.forEach(c => c.items.forEach((it, n) => { const v = E.hadith[pg + ":" + c.id + ":" + n]; if (v) _enHadMap.set(it.text, v); })));
  }
  return _enHadMap.get(text) || null;
}
/* ترجمة أي نص مشارَك (حديث، ذكر، حصن المسلم، السبحة) للبطاقة المصوّرة في الواجهة الإنجليزية */
let _enAny = null, _enAnyHisn = false;
function enForText(text){
  const E = enTr(); if (!E) return null;
  const nk = t => String(t || "").replace(/\s+/g, " ").trim();
  const hisnReady = typeof hisnMuslim !== "undefined";
  if (!_enAny || (hisnReady && !_enAnyHisn)) {
    _enAny = new Map();
    HSRC()
      .forEach(([pg, cats]) => cats.forEach(c => c.items.forEach((it, n) => { const v = E.hadith[pg + ":" + c.id + ":" + n]; if (v) _enAny.set(nk(it.text), [v[0], EN_SRC[v[2]], v[1] === 1]); })));
    const L = AZ_LISTS();
    Object.keys(L).forEach(k => (L[k] || []).forEach((z, i) => { const t = E.azkar[k] && E.azkar[k][i]; if (t && !_enAny.has(nk(z.text))) _enAny.set(nk(z.text), [t, EN_SRC.H]); }));
    if (E.tasbih) Object.keys(E.tasbih).forEach(k => _enAny.set(nk(k), [E.tasbih[k][0], EN_SRC[E.tasbih[k][1]] || E.tasbih[k][1]]));
    if (E.quran && typeof quranDua !== "undefined") quranDua.forEach((d, i) => { const q = E.quran[i]; if (q) _enAny.set(nk(d.text), [q[0] + (q[1] ? "\n" + q[1] : ""), EN_SRC.Q, q[2] ? "Translation of the full verse" : false]); });
    if (E.sunnah && typeof sunnahDua !== "undefined") sunnahDua.forEach((g, gi) => g.items.forEach((d, n) => { const t = E.sunnah[gi + ":" + n]; if (t && !_enAny.has(nk(d.text))) _enAny.set(nk(d.text), [t[0], EN_SRC[t[2]], t[1] === 1]); }));
    if (hisnReady && E.hisn) { hisnMuslim.forEach((ch, ci) => ch.items.forEach((d, ii) => { const t = E.hisn[ci] && E.hisn[ci][ii]; if (t && !_enAny.has(nk(d.text))) _enAny.set(nk(d.text), [t, EN_SRC.H]); })); _enAnyHisn = true; }
  }
  return _enAny.get(nk(text)) || null;
}
const AZ_LISTS = () => ({ morning: azkarMorning, evening: azkarEvening, sleep: azkarSleep, prayer: azkarPrayer });
function zikrEn(key, z){
  const E = enTr(); if (!E || !E.azkar[key]) return;
  const box = document.getElementById(key + "ZikrBox"); if (!box) return;
  let el = document.getElementById(key + "ZikrEn");
  if (!el) { el = document.createElement("div"); el.id = key + "ZikrEn"; el.className = "zikr-en"; box.insertAdjacentElement("afterend", el); }
  const i = (AZ_LISTS()[key] || []).indexOf(z);
  const t = i >= 0 ? E.azkar[key][i] : null;
  el.innerHTML = "";
  if (t) el.appendChild(enBlock(t, z && z.hisn === false ? EN_SRC.B : EN_SRC.H));
  el.hidden = !t;
}
function zikrSrc(key, z){
  try { zikrEn(key, z); } catch (e) {}
  const box = document.getElementById(key + "ZikrBox");
  if (!box) return;
  let el = document.getElementById(key + "ZikrSrc");
  if (!el) {
    el = document.createElement("div"); el.id = key + "ZikrSrc"; el.className = "zikr-src";
    el.addEventListener("click", e => { e.stopPropagation(); if (el.dataset.full) openSheet(tr("المصدر"), `<p class="src-full">${escHtml(el.dataset.full)}</p>`); });
    const view = document.getElementById(key);
    const fin = document.getElementById(key + "FinishMsg");
    if (fin && fin.parentNode) fin.parentNode.insertBefore(el, fin); else (view || box.parentNode).appendChild(el);
  }
  const list = (z && z.src ? z.src : []).filter(t => !/^وإذا أمسى قال/.test(t));
  // أذكار الصلاة والصباح والمساء والنوم مأخوذة من «حصن المسلم»: يُكتب المصدر كما هو فيه، وفي آخره (حصن المسلم)
  const hisnTag = list.length && !(z && z.hisn === false) ? (currentLang() === "en" ? " (Hisn al-Muslim)" : " (حصن المسلم)") : "";
  el.classList.remove("open");
  el.textContent = list.length ? (typeof tr === "function" ? tr("المصدر:") : "المصدر:") + " " + list.join(" ") + hisnTag : "";
  el.dataset.full = list.join(" ") + hisnTag;
  el.hidden = !list.length;
  azkarEnLayout(key); requestAnimationFrame(() => azkarEnLayout(key)); setTimeout(() => azkarEnLayout(key), 120);
}
/* الواجهة الإنجليزية في الأذكار: الشاشة الظاهرة تُقسم بالتساوي بين مربع الذكر العربي ومربع الترجمة،
   والعدّاد ثابت ملاصق لأسفل الشاشة الظاهرة (فوق الشريط السفلي) في كل ذكر */
function azkarEnLayout(key){
  try {
    if (!["morning", "evening", "sleep", "prayer"].includes(key)) return;
    const ar = document.getElementById(key + "ZikrBox"), en = document.getElementById(key + "ZikrEn"), ctr = document.querySelector("#" + key + " .touch");
    if (!ar || !ctr || !ar.offsetParent || !ctr.offsetParent) return;
    const nav = document.getElementById("bottomNav");
    const ns = nav ? getComputedStyle(nav) : null; const navTop = ns && ns.display !== "none" ? window.innerHeight - nav.offsetHeight - (parseFloat(ns.bottom) || 0) : window.innerHeight; // مكان الشريط السفلي الثابت (لا يتأثر بحركته)
    const docTop = el => { let t = 0; while (el) { t += el.offsetTop; el = el.offsetParent; } return t; }; // لا يتأثر بالحركة ولا التمرير
    const SRC = 40; // مكان سطر المصدر تحت العدّاد (مع هامش يمنع تمرير الصفحة)
    const hasEn = en && !en.hidden;
    // العدّاد أكبر ويتناسب مع طول الشاشة (ثابت لكل مقاس شاشة، لا يتغير بين الأذكار)
    const room = navTop - SRC - docTop(ar);
    const cH = Math.round(Math.max(hasEn ? 100 : 140, Math.min(210, room * 0.36, room - (hasEn ? 150 : 80))));
    ctr.style.setProperty("height", cH + "px", "important"); ctr.style.setProperty("min-height", cH + "px", "important");
    const cn = ctr.querySelector(".touch-count"); if (cn) cn.style.fontSize = Math.round(Math.min(72, Math.max(40, cH * 0.34))) + "px";
    const setH = h => { h = Math.max(64, Math.round(h)); ar.style.setProperty("height", h + "px", "important"); ar.style.setProperty("max-height", "none", "important");
      if (hasEn) { en.style.height = h + "px"; } };
    if (en && !hasEn) en.style.height = "";
    // الارتفاع يُحسب مرة لكل مقاس شاشة ثم يُثبَّت، فلا يتحرك العدّاد بين الأذكار (ولا يتأثر بحركة الضغط)
    const ck = key + "|" + window.innerWidth + "x" + window.innerHeight + "|" + hasEn + "|" + document.documentElement.style.getPropertyValue("--font-base");
    azkarEnLayout.c = azkarEnLayout.c || {};
    void ck;
    const gapEnAr = hasEn ? (en.getBoundingClientRect().top - ar.getBoundingClientRect().bottom) : 0;
    let h = hasEn ? (ar.offsetHeight) : ar.offsetHeight;
    for (let k = 0; k < 5; k++) {
      const bottom = docTop(ctr) + ctr.offsetHeight;
      const diff = (navTop - SRC) - bottom;
      if (Math.abs(diff) < 1) break;
      h += hasEn ? Math.floor(diff / 2) : diff;
      setH(h);
    }
    if (!hasEn && en) en.style.height = "";
    void gapEnAr;
  } catch (e) {}
}
const _azLay = () => { try { const k = location.hash.slice(1); if (["morning", "evening", "sleep", "prayer"].includes(k)) azkarEnLayout(k); } catch (e) {} };
window.addEventListener("hashchange", () => { setTimeout(_azLay, 60); setTimeout(_azLay, 400); });
window.addEventListener("load", () => setTimeout(_azLay, 300));
window.addEventListener("resize", () => { try { const k = location.hash.slice(1); if (["morning", "evening", "sleep", "prayer"].includes(k)) azkarEnLayout(k); } catch (e) {} });
/* يعرض حالة الذكر الحالي (النص + العداد + التقدم) */
function renderAzkar(key){
  const st = AZ[key];
  const z = st.list[st.i];
  if (!z) return;
  document.getElementById(key + "ZikrBox").textContent = z.text; zikrSrc(key, z);
  document.getElementById(key + "TouchCount").innerText = cntTxt(st.c, z.repeat);
  updateAzkarProgress(key, st.i, st.c, st.list);
}

/* الاستكمال من آخر موضع محفوظ اليوم */
function resumeAzkar(key){
  let saved = null;
  try{ saved = JSON.parse(localStorage.getItem("azkarPos_" + key) || "null"); }catch(e){}
  const st = AZ[key];
  // لا نستكمل إن تغيّر ترتيب الأذكار بعد التحديث (نص الذكر المحفوظ لا يطابق موضعه)
  if (saved && saved.d === localDayKey() && saved.i < st.list.length
      && (saved.i > 0 || saved.c > 0)
      && (saved.t === undefined ? false : saved.t === String((st.list[saved.i] || {}).text || "").slice(0, 24))){
    st.i = saved.i;
    st.c = saved.c;
    showToast("تم الاستكمال من حيث توقفت");
  }
  renderAzkar(key);
}

function restartAzkar(key){
  clearAzkarPos(key);
  AZ[key].open();
}

/* تراجع عن آخر ضغطة */
function undoAzkar(key){
  const st = AZ[key];
  if (currentMode !== key){ showToast("انتهت الأذكار، اضغط «من البداية»"); return; }
  if (st.c > 0){
    st.c--;
  } else if (st.i > 0){
    st.i--;
    st.c = Math.max(st.list[st.i].repeat - 1, 0);
  } else {
    return;
  }
  saveAzkarPos(key);
  renderAzkar(key);
}

function updateAzkarProgress(key, index, count, list){
  const total = list.length;
  const z = list[index];
  const label = document.getElementById(key + "ProgressLabel");
  const pct = document.getElementById(key + "ProgressPct");
  const bar = document.getElementById(key + "ProgressBar");
  const done = index + (z && count >= z.repeat ? 1 : 0);
  const ratio = total ? done / total : 0;
  if (label) label.textContent = `الذكر ${Math.min(index + 1, total)} من ${total}`;
  if (pct) pct.textContent = Math.round(ratio * 100) + "%";
  if (bar) bar.style.width = (ratio * 100) + "%";
  const touch = document.querySelector("#" + key + " .touch");
  if (touch && z) touch.style.setProperty("--p", Math.min(count / z.repeat, 1));
  const box = document.getElementById(key + "ZikrBox");
  if (box && z) box.classList.toggle("quran-text", z.text.includes("•"));
  if (typeof azkarNextAnim === "function") azkarNextAnim(key, index);
}
function finishAzkarProgress(key){
  clearAzkarPos(key);
  logActivity("a", key);
  try { const d = lsJSON("azkarDoneAt", {}, isObj) || {}; d[key] = Date.now(); localStorage.setItem("azkarDoneAt", JSON.stringify(d)); } catch (e) {}
  try { markAzkarDone(); } catch (e) {}
  try { updateAzkarNavDot(); } catch (e) {}
  const label = document.getElementById(key + "ProgressLabel");
  const pct = document.getElementById(key + "ProgressPct");
  const bar = document.getElementById(key + "ProgressBar");
  if (label) label.textContent = "اكتملت الأذكار";
  if (pct) pct.textContent = "100%";
  if (bar) bar.style.width = "100%";
}

/* =========================================================
   🆕 اهتزاز خفيف مع كل ضغطة
   ========================================================= */
let tapVibrate = localStorage.getItem("tapVibrate") || "off";   // الافتراضي: اهتزاز عند الاكتمال فقط
function setTapVibrate(v){
  tapVibrate = v;
  localStorage.setItem("tapVibrate", v);
  try { tsbHapSync(); } catch (e) {}
}
function tapFeedback(){
  // 30ms: الاهتزاز الأقصر من ذلك لا يُحَس في كثير من جوالات أندرويد (مثل جالكسي)
  if (tapVibrate === "on" && navigator.vibrate) navigator.vibrate(30);
}
/* 📳 الآيفون لا يدعم navigator.vibrate؛ فمساحة العدّاد «label» لمفتاح مخفي (switch)،
   وكل ضغطة حقيقية تحرّكه فيهتز الجوال (iOS 18 فما بعد). يُلغى الربط إذا أوقف المستخدم الاهتزاز */
function tsbHapSync(){
  const lab = document.querySelector("#tasbeeh label.touch"); if (!lab) return;
  let on = true; try { on = tapVibrate === "on"; } catch (e) { on = (localStorage.getItem("tapVibrate") || "off") === "on"; }
  if (on) lab.setAttribute("for", "tsbHap"); else lab.removeAttribute("for");
  if (!lab.dataset.hapPre) {
    lab.dataset.hapPre = "1";
    // في الآيفون: إذا كان اهتزاز كل ضغطة متوقفًا و«تنبيه الاكتمال» اهتزاز، يُربط المفتاح قبل الضغطة التي تُكمل العدد
    // (أو عند كل ٣٣ في عدّ ١٠٠ فأكثر، أو كل ١٠٠ في العدّ المفتوح) فيهتز عندها فقط
    lab.addEventListener("pointerdown", () => {
      let tapOn = true; try { tapOn = tapVibrate === "on"; } catch (e) {}
      if (tapOn) return;
      let milestone = false;
      try {
        if (completionMode === "vibrate" && currentZikr) {
          const next = count + 1, m = Number(max);
          if (!max || max === Infinity) milestone = next % 100 === 0;
          else milestone = next >= m || (m >= 99 && next % 33 === 0);
        }
      } catch (e) {}
      if (milestone) lab.setAttribute("for", "tsbHap"); else lab.removeAttribute("for");
    }, { passive: true });
  }
}

/* =========================================================
   🆕 الشريط السفلي
   ========================================================= */
const NAV_TABS = {
  home:"home",
  quran:"quran",
  azkarHub:"azkar", morning:"azkar", evening:"azkar", prayer:"azkar", sleep:"azkar",
  tasbeeh:"tasbeeh",
  prayersTime:"more", library:"more", hisn:"more", names:"more", asma2:"more", hadith:"more", fadail:"more", qdhikr:"more", adab:"more", tarhib:"more",
  dua:"more", jawamiDua:"more", sunnahDua:"more", favorites:"more", search:"home", settings:"more"
};
function setActiveNav(route){
  const tab = NAV_TABS[route || "home"] ||
    (String(route).startsWith("fadail-") || String(route).startsWith("h-") || /^hisnb?-/.test(String(route)) ? "more" :
     String(route).startsWith("mushaf-") ? "quran" : "");
  document.querySelectorAll("#bottomNav button").forEach(b =>
    b.classList.toggle("active", b.dataset.tab === tab));
}

/* =========================================================
   🆕 بطاقة الوقت في الرئيسية
   ========================================================= */
function toMinutes(hm){
  const [h, m] = String(hm).split(":").map(Number);
  return h * 60 + m;
}
function formatTime12(hm){
  let [h, m] = String(hm).split(":").map(Number);
  const suffix = h >= 12 ? "م" : "ص";
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, "0")} ${suffix}`;
}
function currentSuggestion(){
  const now = new Date();
  const mins = now.getHours() * 60 + now.getMinutes();
  const p = getCachedPrayers();
  let key;
  if (p && p.Fajr && p.Dhuhr && p.Asr && p.Isha){
    if (mins >= toMinutes(p.Fajr) && mins < toMinutes(p.Dhuhr)) key = "morning";
    else if (mins >= toMinutes(p.Asr) && mins < toMinutes(p.Isha)) key = "evening";
    else if (mins >= toMinutes(p.Isha) || mins < toMinutes(p.Fajr)) key = "sleep";
    else key = "tasbeeh";
  } else {
    const h = now.getHours();
    if (h >= 4 && h < 11) key = "morning";
    else if (h >= 15 && h < 20) key = "evening";
    else if (h >= 20 || h < 4) key = "sleep";
    else key = "tasbeeh";
  }
  const info = {
    morning: { kicker:"🌅 وقت أذكار الصباح", title:"أذكار الصباح" },
    evening: { kicker:"🌙 وقت أذكار المساء", title:"أذكار المساء" },
    sleep:   { kicker:"🌌 قبل النوم", title:"أذكار النوم" },
    tasbeeh: { kicker:"📿 لا يزال لسانك رطبًا من ذكر الله", title:"السبحة" }
  };
  return { key, ...info[key] };
}
function renderSmartCard(){
  const s = currentSuggestion();
  document.getElementById("smartKicker").textContent = s.kicker;
  document.getElementById("smartTitle").textContent = s.title;
  document.getElementById("smartGo").onclick = () => navigate(s.key);
  updateSmartPrayer();
}
function updateSmartPrayer(){
  const nameEl = document.getElementById("smartPrayerName");
  const timeEl = document.getElementById("smartPrayerTime");
  const p = getCachedPrayers();
  if (!p || !p.Fajr){
    nameEl.textContent = "🕰️ افتح المواقيت لمعرفة الصلاة القادمة";
    timeEl.textContent = "";
    return;
  }
  const next = getNextPrayer(p);
  const diff = Math.max(0, next.time - new Date());
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const sec = Math.floor((diff % 60000) / 1000);
  nameEl.textContent = `🕰️ ${PRAYER_AR[next.name]} ${formatTime12(p[next.name])}`;
  timeEl.textContent = `${h}:${String(m).padStart(2,"0")}:${String(sec).padStart(2,"0")}`;
}
setInterval(() => { if (isHomeActive) updateSmartPrayer(); }, 1000);


/* =========================================================
   🌓 المظهر (تلقائي / فاتح / داكن)
   ========================================================= */
function getThemeMode(){
  let m = localStorage.getItem("themeMode");
  if (!m){
    const old = localStorage.getItem("night");
    m = old === "1" ? "dark" : old === "0" ? "light" : "auto";
  }
  return m;
}
function applyTheme(){
  const m = getThemeMode();
  const dark = m === "dark" ||
    (m === "auto" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.body.classList.toggle("night", dark);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = dark ? "#020617" : "#0f766e";
}
function setThemeMode(v){
  localStorage.setItem("themeMode", v);
  applyTheme();
}
function toggleNight(){
  setThemeMode(document.body.classList.contains("night") ? "light" : "dark");
}
if (window.matchMedia){
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const onChange = () => { if (getThemeMode() === "auto") applyTheme(); };
  if (mq.addEventListener) mq.addEventListener("change", onChange);
  else if (mq.addListener) mq.addListener(onChange);
}

/* =========================================================
   📿 السبحة: ذكر خاص
   ========================================================= */
/* =========================================================
   📿 السبحة: صفحة ثابتة — اختيار الذكر والفضل والإضافة والتصفير في الشريط العلوي
   ========================================================= */
/* يوم السبحة من الفجر إلى الفجر: قبل الفجر يُحسب من اليوم السابق */
function tsbDayKey(){
  const d = new Date(), m = d.getHours() * 60 + d.getMinutes();
  let F = 300; try { F = dayPrayerMins().Fajr; } catch (e) {}
  if (m < F) d.setDate(d.getDate() - 1);
  return d.toLocaleDateString("en-CA");
}
function ensureTsbDay(){
  const k = tsbDayKey();
  const prev = localStorage.getItem("lastStatsDay");
  if (prev !== k) {
    for (const x in stats) delete stats[x];
    try { localStorage.removeItem("stats"); localStorage.setItem("lastStatsDay", k); } catch (e) {}
    // يوم جديد (من الفجر): عدّاد كل ذكر يبدأ من الصفر، ويبقى العدّاد الرقمي حتى يمسحه صاحبه
    if (prev) tsbResetZikrCounters();
  }
  return k;
}
function tsbResetZikrCounters(){
  const keys = new Set(Object.keys(TASBIH_SRC));
  try { getCustomZikr().forEach(v => keys.add(v)); } catch (e) {}
  try { [...(document.getElementById("zikr")?.options || [])].forEach(o => { if (o.value) keys.add(o.value); }); } catch (e) {}
  keys.delete(FREE_COUNTER); keys.delete("");
  keys.forEach(v => { try { if (localStorage.getItem(v) !== null) localStorage.setItem(v, "0"); } catch (e) {} });
  if (currentZikr && currentZikr !== FREE_COUNTER) {
    count = 0;
    try { countEl.innerText = 0; setTouchCount(0); tasbeehRing(); } catch (e) {}
  }
}
function tsbL(a, e){ return currentLang() === "en" ? e : a; }
function zikrLabel(v){
  if (v === FREE_COUNTER) return tsbL("العدّاد الرقمي", "Digital counter");
  return v;
}
function selectZikr(v){
  const sel = document.getElementById("zikr"); if (!sel) return;
  if (![...sel.options].some(o => o.value === v)) v = FREE_COUNTER;
  sel.value = v;
  changeZikr();
}
function isCustomZikr(v){ return getCustomZikr().indexOf(v) >= 0; }
function updateTsbBar(){
  const info = document.getElementById("zikrInfoBtn"), mb = document.getElementById("tsbMaxBtn");
  const free = !currentZikr || currentZikr === FREE_COUNTER;
  if (info) {
    const custom = isCustomZikr(currentZikr);
    const hasFadl = !free && !custom && zikrFadlList(currentZikr).length > 0;
    const canShare = !free && !custom && !!TASBIH_SRC[currentZikr];
    info.hidden = !(hasFadl || canShare);
    if (hasFadl) { info.textContent = tsbL("الفضل", "Virtue"); info.setAttribute("aria-label", tsbL("فضل الذكر", "Virtue of this dhikr")); }
    else { info.innerHTML = icon("share"); info.setAttribute("aria-label", tsbL("مشاركة الذكر صورة", "Share dhikr as image")); }
  }
  if (mb) {
    mb.hidden = free;
    mb.textContent = max ? numL(max) : tsbL("العدد", "Count");
    mb.classList.toggle("set", !!max);
  }
  const z = document.getElementById("zikrText");
  if (z) {
    if (free) z.innerText = "";
    const L = (z.innerText || "").length;
    z.classList.remove("zl-s", "zl-m", "zl-l", "zl-xl");
    z.classList.add(L <= 28 ? "zl-s" : L <= 70 ? "zl-m" : L <= 130 ? "zl-l" : "zl-xl");
  }
  const pt = document.getElementById("zikrPickT");
  if (pt) pt.textContent = free ? zikrLabel(FREE_COUNTER) : (currentZikr || tsbL("اختر الذكر", "Choose a dhikr"));
  tsbHapSync();
  const en = document.getElementById("zikrTextEn"); if (en) en.hidden = true;
  updateZikrToday();
}
function updateZikrToday(){
  const el = document.getElementById("tsbLabel"); if (!el) return;
  const dk = ensureTsbDay();
  const n = (stats[dk] && stats[dk][currentZikr]) || 0;
  const free = !currentZikr || currentZikr === FREE_COUNTER;
  el.textContent = free || !n ? "" : tsbL("اليوم: ", "Today: ") + numL(n);
}
function openMaxPicker(){
  const w = document.createElement("div"); w.className = "mx-grid";
  TASBIH_COUNTS.forEach(v => {
    const b = document.createElement("button"); b.type = "button";
    b.className = "mx-item" + (max === v ? " on" : "");
    b.textContent = numL(v);
    b.onclick = () => { closeSheet(); setMax(v); updateTsbBar(); };   // الضغط على العدد المختار مرة ثانية يلغيه
    w.appendChild(b);
  });
  openSheet(tsbL("العدد", "Count"), w);
}
function openZikrPicker(){
  const sel = document.getElementById("zikr"); if (!sel) return;
  const w = document.createElement("div"); w.className = "zp-list";
  [...sel.options].filter(o => o.value).forEach(o => {
    const b = document.createElement("button"); b.type = "button"; b.className = "zp-item" + (o.value === currentZikr ? " on" : "");
    b.textContent = zikrLabel(o.value); b.dir = "auto";
    try { const E = enTr(); const t = E && E.tasbih && E.tasbih[o.value]; if (t) { const en = document.createElement("small"); en.className = "zp-en"; en.dir = "ltr"; en.textContent = t[0]; b.appendChild(en); } } catch (e) {}
    if (o.value === FREE_COUNTER) b.classList.add("zp-free");
    if (o.dataset.custom) b.classList.add("zp-custom");
    b.onclick = () => { closeSheet(); selectZikr(o.value); };
    w.appendChild(b);
  });
  openSheet(tsbL("اختر الذكر", "Choose a dhikr"), w);
  const on = w.querySelector(".on"); if (on) setTimeout(() => on.scrollIntoView({ block: "center" }), 50);
}
function openZikrInfo(){
  const custom = isCustomZikr(currentZikr);
  const list = custom ? [] : zikrFadlList(currentZikr);
  if (!list.length) { shareTasbihZikr(); return; }
  const w = document.createElement("div"); w.className = "zf-sheet";
  list.forEach(([t, src], i) => {
    const c = document.createElement("div"); c.className = "zf-card";
    const p = document.createElement("p"); p.className = "zf-text"; p.textContent = t; p.dir = "rtl"; p.lang = "ar";
    const s = document.createElement("div"); s.className = "zf-src"; s.textContent = src; s.dir = "rtl"; s.lang = "ar";
    c.append(p, s);
    if (TASBIH_SRC[currentZikr]) {
      const b = document.createElement("button"); b.type = "button"; b.className = "mini-btn zf-share";
      b.innerHTML = icon("share"); b.append(" " + tsbL("مشاركة صورة", "Share as image"));
      b.onclick = () => { zikrFadlIdx = i; closeSheet(); shareTasbihZikr(); };
      c.appendChild(b);
    }
    w.appendChild(c);
  });
  openSheet(tsbL("فضل الذكر", "Virtue of this dhikr"), w);
}
function openAddZikr(){
  const w = document.createElement("div"); w.className = "za-sheet";
  const row = document.createElement("div"); row.className = "za-row";
  const inp = document.createElement("input"); inp.type = "text"; inp.id = "customZikrInput"; inp.placeholder = tsbL("اكتب الذكر", "Type the dhikr"); inp.setAttribute("aria-label", inp.placeholder);
  const add = document.createElement("button"); add.type = "button"; add.className = "mini-btn primary"; add.textContent = tsbL("إضافة", "Add");
  add.onclick = () => { if (!(inp.value || "").trim()) { showToast(tsbL("اكتب الذكر أولًا", "Type the dhikr first")); return; } addCustomZikr(); closeSheet(); };
  inp.onkeydown = e => { if (e.key === "Enter") add.click(); };
  row.append(inp, add); w.appendChild(row);
  const mine = getCustomZikr();
  if (mine.length) {
    const h = document.createElement("div"); h.className = "za-h"; h.textContent = tsbL("أذكارك", "Your adhkar"); w.appendChild(h);
    mine.forEach(t => {
      const r = document.createElement("div"); r.className = "za-item";
      const n = document.createElement("span"); n.textContent = t; n.dir = "auto";
      const d = document.createElement("button"); d.type = "button"; d.className = "za-del"; d.setAttribute("aria-label", tsbL("حذف", "Delete")); d.innerHTML = icon("trash-2");
      d.onclick = () => { removeCustomZikr(t); r.remove(); };
      r.append(n, d); w.appendChild(r);
    });
  }
  openSheet(tsbL("إضافة ذكر خاص", "Add your own dhikr"), w);
  setTimeout(() => inp.focus(), 80);
}
function removeCustomZikr(t){
  const sel = document.getElementById("zikr");
  localStorage.setItem("customZikr", JSON.stringify(getCustomZikr().filter(x => x !== t)));
  localStorage.removeItem(t);
  const o = sel && [...sel.options].find(x => x.value === t && x.dataset.custom); if (o) o.remove();
  if (currentZikr === t) selectZikr(FREE_COUNTER);
  showToast(tsbL("تم حذف الذكر", "Dhikr deleted"));
}
/* حجم دائرة العدّاد حسب المساحة المتبقية، فتبقى الصفحة كلها ظاهرة بلا تمرير */
function fitTsb(){
  const v = document.getElementById("tasbeeh");
  if (!v || v.classList.contains("hidden")) return;
  const t = v.querySelector(".touch"); if (!t) return;
  v.style.removeProperty("--th");
  const nav = document.querySelector(".bottom-nav");
  const ctl = v.querySelector(".tasbeeh-controls");
  const navH = nav ? nav.getBoundingClientRect().height : 0;
  const ctlH = ctl && ctl.offsetParent ? ctl.getBoundingClientRect().height + 6 : 0;
  const top = t.getBoundingClientRect().top + window.scrollY;
  const free = v.classList.contains("free-mode");
  const h = Math.round(window.innerHeight - top - ctlH - navH - 26);
  v.style.setProperty("--th", Math.max(220, Math.min(900, h)) + "px");
}
window.addEventListener("resize", () => { try { fitTsb(); } catch (e) {} });
function resetTsb(){
  if (!currentZikr) return;
  const free = currentZikr === FREE_COUNTER;
  const w = document.createElement("div"); w.className = "sheet-actions tsb-reset";
  const b1 = document.createElement("button"); b1.type = "button"; b1.className = "primary"; b1.textContent = tsbL("مسح العدّاد", "Clear the counter");
  b1.onclick = () => { closeSheet(); count = 0; localStorage.setItem(currentZikr, 0); setTouchCount(0); tasbeehRing(); playBeep(300, 0.1); };
  w.appendChild(b1);
  if (!free) {
    const b2 = document.createElement("button"); b2.type = "button"; b2.textContent = tsbL("مسح عدد اليوم لهذا الذكر", "Clear today's count for this dhikr");
    b2.onclick = () => {
      closeSheet(); const dk = ensureTsbDay();
      if (stats[dk]) { delete stats[dk][currentZikr]; try { localStorage.setItem("stats", JSON.stringify(stats)); } catch (e) {} }
      updateZikrToday(); showToast(tsbL("تم مسح عدد اليوم", "Today's count cleared"));
    };
    w.appendChild(b2);
  }
  openSheet(tsbL("مسح", "Clear"), w);
}

function getCustomZikr(){
  try { return lsJSON("customZikr", [], v => isArr(v) && v.every(x => typeof x === "string")); }
  catch(e){ return []; }
}
function loadCustomZikr(){
  const sel = document.getElementById("zikr");
  if (!sel) return;
  getCustomZikr().forEach(t => {
    const o = document.createElement("option");
    o.textContent = t;
    o.value = t;
    o.dataset.custom = "1";
    sel.appendChild(o);
  });
}
function addCustomZikr(){
  const input = document.getElementById("customZikrInput");
  const text = (input.value || "").trim();
  if (!text){ showToast("اكتب الذكر أولًا"); return; }
  const list = getCustomZikr();
  const sel = document.getElementById("zikr");
  const exists = Array.from(sel.options).some(o => o.value.trim() === text);
  if (!exists){
    list.push(text);
    localStorage.setItem("customZikr", JSON.stringify(list));
    const o = document.createElement("option");
    o.textContent = text;
    o.value = text;
    o.dataset.custom = "1";
    sel.appendChild(o);
  }
  sel.value = text;
  input.value = "";
  changeZikr();
  showToast(tsbL("تمت إضافة الذكر", "Dhikr added"));
}
function deleteCustomZikr(){
  const sel = document.getElementById("zikr");
  const opt = sel.options[sel.selectedIndex];
  if (!opt || !opt.dataset.custom) return;
  const list = getCustomZikr().filter(t => t !== opt.value);
  localStorage.setItem("customZikr", JSON.stringify(list));
  localStorage.removeItem(opt.value);
  opt.remove();
  sel.value = "";
  changeZikr();
  showToast("تم حذف الذكر");
}
function updateCustomDeleteBtn(){
  const sel = document.getElementById("zikr");
  const btn = document.getElementById("deleteCustomZikrBtn");
  if (!sel || !btn) return;
  const opt = sel.options[sel.selectedIndex];
  btn.style.display = opt && opt.dataset.custom ? "inline-block" : "none";
}

/* =========================================================
   📊 سجل أسبوعي للسبحة
   ========================================================= */
function getHistory(){
  try { return lsJSON("tasbeehHistory", {}, isObj); }
  catch(e){ return {}; }
}
function addHistory(){
  const h = getHistory();
  const k = localDayKey();
  h[k] = (h[k] || 0) + 1;
  // نحتفظ بآخر 60 يومًا فقط
  const keys = Object.keys(h).sort();
  while (keys.length > 60) delete h[keys.shift()];
  localStorage.setItem("tasbeehHistory", JSON.stringify(h));
}
function dayKeyOffset(n){
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}
function renderWeekly(){
  const box = document.getElementById("weeklyStats");
  if (!box) return;
  // الإحصائيات يومية فقط (أُلغي السجل الأسبوعي)
  box.innerHTML = ""; box.style.display = "none"; return;
  const h = getHistory();
  const days = [];
  for (let i = 6; i >= 0; i--){
    const d = dayKeyOffset(i);
    const k = d.toLocaleDateString("en-CA");
    days.push({
      label: i === 0 ? "اليوم" : d.toLocaleDateString("ar", { weekday: "short" }),
      n: h[k] || 0
    });
  }
  const maxN = Math.max(1, ...days.map(d => d.n));
  const week = days.reduce((a, d) => a + d.n, 0);

  // الأيام المتتالية
  let streak = 0;
  let start = (h[localDayKey()] || 0) > 0 ? 0 : 1;
  for (let i = start; i < 60; i++){
    const k = dayKeyOffset(i).toLocaleDateString("en-CA");
    if ((h[k] || 0) > 0) streak++; else break;
  }

  box.innerHTML = "";
  const head = document.createElement("div");
  head.className = "weekly-head";
  head.innerHTML = `<span>📊 آخر 7 أيام: <strong>${week}</strong></span><span>📆 أيام متتالية: <strong>${streak}</strong></span>`;
  const bars = document.createElement("div");
  bars.className = "weekly-bars";
  days.forEach(d => {
    const col = document.createElement("div");
    col.className = "weekly-col";
    const num = document.createElement("small");
    num.textContent = d.n || "";
    const bar = document.createElement("div");
    bar.className = "weekly-bar";
    bar.style.height = Math.max(4, Math.round(d.n / maxN * 70)) + "px";
    if (!d.n) bar.classList.add("empty");
    const lab = document.createElement("small");
    lab.textContent = d.label;
    col.append(num, bar, lab);
    bars.appendChild(col);
  });
  box.append(head, bars);
}

/* =========================================================
   ⭐ المفضلة
   ========================================================= */
function getFavorites(){
  try { return lsJSON("favorites", [], v => isArr(v) && v.every(x => isObj(x) && typeof x.text === "string")).filter(x => x.source !== "محمد مصطفى"); }
  catch(e){ return []; }
}
function isFav(text){
  return getFavorites().some(f => f.text === text);
}
function toggleFav(item){
  let list = getFavorites();
  if (list.some(f => f.text === item.text)){
    list = list.filter(f => f.text !== item.text);
    showToast("أزيل من المفضلة");
  } else {
    list.unshift({ text: item.text, source: item.source || "", type: item.type || "" });
    showToast("أضيف إلى المفضلة ⭐");
  }
  localStorage.setItem("favorites", JSON.stringify(list));
}
function makeStar(item, onChange){
  const b = document.createElement("button");
  b.className = "mini-btn star-btn";
  const paint = () => {
    const on = isFav(item.text);
    b.textContent = (typeof tr === "function" ? tr : x => x)(on ? "★ في المفضلة" : "☆ أضف للمفضلة");
    b.classList.toggle("on", on);
  };
  paint();
  b.addEventListener("click", e => {
    e.stopPropagation();
    toggleFav(item);
    paint();
    if (onChange) onChange();
  });
  return b;
}
function renderItemList(container, items, opts = {}){
  container.innerHTML = "";
  const ul = document.createElement("ul");
  ul.className = "dua-list";
  items.forEach(it => {
    const li = document.createElement("li");
    if (it.type){
      const t = document.createElement("small");
      t.className = "item-type";
      if (currentLang() === "en") {
        const one = x => { const y = tr(x); if (y !== x) return y;
          const hi = typeof hisnMuslim !== "undefined" ? hisnMuslim.findIndex(c => c.title === x) : -1;   // عنوان باب من حصن المسلم
          return hi >= 0 ? hisnTitle(hi) : x; };
        t.textContent = String(it.type).split(" · ").map(one).join(" · "); t.dir = "ltr";
      } else t.textContent = it.type;
      li.appendChild(t);
    }
    const p = document.createElement("div");
    p.textContent = it.text;
    p.style.whiteSpace = "pre-line";
    li.appendChild(p);
    if (it.source){
      const src = document.createElement("small");
      src.className = "dua-source";
      src.textContent = it.source;
      li.appendChild(src);
    }
    if (currentLang() === "en") { try { const v = enForText(it.text); if (v) li.appendChild(enBlock(v[0], v[1], v[2])); } catch (e) {} } // الترجمة في الواجهة الإنجليزية
    li.appendChild(makeStar(it, opts.onStar));
    const fk = /أسماء/.test(it.type || "") ? "asma" : /دعاء|أدعية|حصن/.test(it.type || "") ? "dua" : /أذكار/.test(it.type || "") ? "dua" : "hadith";
    li.appendChild(makeImgBtn(() => {
      if (fk === "asma") { const parts = String(it.text).split("\n"); return { kind: "asma", name: parts[0], text: parts.slice(1).join(" "), source: it.source || "" }; }
      return { kind: fk, head: it.type || "", text: it.text, source: it.source || "", quran: /القرآن/.test(it.type || "") };
    }));
    const hisnFav = /^حصن المسلم/.test(it.type || "");
    li.onclick = () => handleDuaCopy(hisnFav
        ? ((it.type.split(" · ")[1] || "") ? it.type.split(" · ")[1] + "\n\n" : "") + it.text + (it.source ? "\n\n" + it.source : "") + "\n" + HISN_BOOK
        : (it.source ? `${it.text}\n\n${it.source}` : it.text),
      fk === "asma" ? "أسماء الله الحسنى" : fk === "dua" ? (hisnFav ? "حصن المسلم" : "دعاء") : (it.type || "حديث نبوي"));
    ul.appendChild(li);
  });
  container.appendChild(ul);
}
let favTab = "all";
function favHadithLabel(text){
  const nz = x => normalizeAr(x).replace(/\s+/g, " ").trim().slice(0, 80); const n = nz(text);
  const pages = [["fadail", "العقيدة والعبادات"], ["qdhikr", "القرآن والذكر والدعاء"], ["adab", "الأخلاق والآداب والمعاملات"], ["tarhib", "المنهيات"]];
  for (const [k, name] of pages) {
    const D = HPAGES[k].data();
    for (const c of D) for (const it of c.items) if (nz(it.text) === n) return ["حديث", name, k === "tarhib" ? "" : c.title].filter(Boolean).join(" · ");
  }
  return "";
}
function renderFavorites(){
  const box = document.getElementById("favoritesContent");
  if (!box) return;
  const list = getFavorites().map(it => (it.type === "حديث" ? { ...it, type: favHadithLabel(it.text) || it.type } : it));
  if (!list.length){
    box.innerHTML = `<div class="empty-state fav-empty"><span class="fe-ic">${icon("star")}</span><b>لا توجد عناصر في المفضلة بعد</b><span>اضغط «أضف للمفضلة» تحت أي حديث أو دعاء أو ذكر ليظهر هنا.</span>
      <div class="fe-go"><button class="mini-btn" onclick="navigate('hadith')">${icon("hadith")} الأحاديث</button><button class="mini-btn" onclick="navigate('dua')">${icon("dua")} الأدعية</button><button class="mini-btn" onclick="navigate('azkarHub')">${icon("azkar")} الأذكار</button></div></div>`;
    return;
  }
  const cats = { all: "الكل", hadith: "الأحاديث", dua: "الأدعية", azkar: "الأذكار", asma: "الأسماء الحسنى" };
  const catOf = it => { const t = String(it.type || ""); return /أذكار/.test(t) ? "azkar" : /دعاء|أدعية|حصن/.test(t) ? "dua" : /أسماء/.test(t) ? "asma" : "hadith"; };
  const present = ["all", ...Object.keys(cats).filter(c => c !== "all" && list.some(it => catOf(it) === c))];
  if (!present.includes(favTab)) favTab = "all";
  box.innerHTML = "";
  if (present.length > 2) {
    const tabs = document.createElement("div");
    tabs.className = "fav-tabs";
    present.forEach(c => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ff-btn" + (c === favTab ? " active" : "");
      const n = c === "all" ? list.length : list.filter(it => catOf(it) === c).length;
      b.textContent = cats[c] + " (" + n + ")";
      b.onclick = () => { favTab = c; renderFavorites(); };
      tabs.appendChild(b);
    });
    box.appendChild(tabs);
  }
  const inner = document.createElement("div");
  box.appendChild(inner);
  renderItemList(inner, favTab === "all" ? list : list.filter(it => catOf(it) === favTab), { onStar: renderFavorites });
}

/* =========================================================
   🔍 البحث
   ========================================================= */
function normalizeAr(s){
  return String(s)
    .replace(/[ً-ٰٟـۖ-ۭ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}
let searchIndex = null;
function buildSearchIndex(){
  const idx = [];
  const add = (text, source, type) => {
    if (!text) return;
    idx.push({ text, source: source || "", type, n: normalizeAr(text + " " + (source || "")) });
  };
  sunnahDua.forEach(g => g.items.forEach(d => add(d.text, d.source, "الدعاء من السنة")));
  jawamiDua.forEach(d => add(d.text, d.source || "", "جوامع الدعاء"));
  quranDua.forEach(d => add(d.text, d.source, "الدعاء من القرآن"));
  if (typeof hisnMuslim !== "undefined") hisnMuslim.forEach(c => c.items.forEach(d => add(d.text, c.title + " · " + (d.src || []).join(" "), "حصن المسلم")));
  [[azkarMorning, "أذكار الصباح"], [azkarEvening, "أذكار المساء"],
   [azkarPrayer, "أذكار الصلاة"], [azkarSleep, "أذكار النوم"]].forEach(([list, type]) => {
    list.forEach(z => add(z.text, `التكرار: ${z.repeat}`, type));
  });
  // الأحاديث من البيانات مباشرة (حتى لو لم تُفتح صفحاتها بعد)
  [["fadail", "العقيدة والعبادات"], ["qdhikr", "القرآن والذكر والدعاء"], ["adab", "الأخلاق والآداب والمعاملات"], ["tarhib", "المنهيات"]].forEach(([k, name]) => {
    HPAGES[k].data().forEach(c => c.items.forEach(it => add(it.text, it.ref, ["حديث", name, k === "tarhib" ? "" : c.title].filter(Boolean).join(" · "))));
  });
  asmaAllah.forEach(a => add(`${a.name}\n${a.description}`, "شرح السعدي", "أسماء الله الحسنى"));
  asma2Data.forEach(a => add(`${a.name}\n${a.meaning}`, "محمد مصطفى", "أسماء الله الحسنى"));
  return idx;
}
let searchTimer = null;
/* 🔍 بحث واحد شامل في الرئيسية: القرآن، الأحاديث، الأدعية، الأذكار وحصن المسلم، أسماء الله الحسنى */
const SEARCH_GROUPS = [
  ["quran", "القرآن الكريم"], ["hadith", "الأحاديث النبوية"], ["dua", "الأدعية"],
  ["azkar", "الأذكار وحصن المسلم"], ["asma", "أسماء الله الحسنى"]
];
function searchGroupOf(type){
  const t = String(type || "");
  if (/^حديث/.test(t)) return "hadith";
  if (/أسماء/.test(t)) return "asma";
  if (/أذكار|حصن/.test(t)) return "azkar";
  if (/دعاء|الدعاء/.test(t)) return "dua";
  return "hadith";
}
function setHomeSearching(on){
  document.getElementById("homeResults")?.classList.toggle("hidden", !on);
}
function runSearch(q){
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => doHomeSearch(q), 220);
}
async function doHomeSearch(q){
  const box = document.getElementById("homeResults");
  if (!box) return;
  const nq = normalizeAr(q || "");
  if (nq.length < 2) { box.innerHTML = ""; setHomeSearching(false); return; }
  setHomeSearching(true);
  try { await ensureHisn(); } catch (e) {}
  if (!searchIndex) searchIndex = buildSearchIndex();
  const words = nq.split(" ").filter(Boolean).map(w => w.length > 4 ? w.replace(/^ال/, "") : w);
  const found = searchIndex.filter(it => words.every(w => it.n.includes(w)));
  const groups = {};
  found.forEach(it => { const g = searchGroupOf(it.type); (groups[g] = groups[g] || []).push(it); });
  box.innerHTML = "";
  const top = document.createElement("div"); top.className = "hr-top";
  const clr = document.createElement("button"); clr.type = "button"; clr.className = "mini-btn"; clr.textContent = "✕ إغلاق البحث";
  clr.onclick = () => { const i = document.getElementById("homeSearch"); if (i) i.value = ""; doHomeSearch(""); };
  const cnt = document.createElement("span"); cnt.className = "search-count"; top.append(cnt, clr); box.appendChild(top);
  // القرآن: يُبحث في النص المخفي وتُعرض النتيجة صورة من صفحة المصحف
  const qSec = document.createElement("div"); box.appendChild(qSec);
  let total = found.length;
  const addGroup = (key, title, items, render) => {
    if (!items.length) return;
    const h = document.createElement("h3"); h.className = "hr-h"; h.textContent = `${title} (${toArabicDigits(items.length)})`;
    const list = document.createElement("div"); list.className = "hr-list";
    let shown = 0;
    const more = document.createElement("button"); more.type = "button"; more.className = "qs-more";
    const step = () => {
      const next = items.slice(shown, shown + (shown ? 10 : 3)); shown += next.length;
      render(list, next);
      more.hidden = shown >= items.length;
      more.textContent = "عرض المزيد (" + toArabicDigits(items.length - shown) + ")";
    };
    more.onclick = step;
    step();
    return [h, list, more];
  };
  SEARCH_GROUPS.slice(1).forEach(([k, title]) => {
    const els = addGroup(k, title, groups[k] || [], (list, next) => { const tmp = document.createElement("div"); renderItemList(tmp, next); while (tmp.firstChild) list.appendChild(tmp.firstChild); });
    if (els) els.forEach(e => box.appendChild(e));
  });
  cnt.textContent = total ? `${toArabicDigits(total)} نتيجة` : "";
  // القرآن (تحميل النص عند أول بحث)
  try {
    if (!quranText) { qSec.innerHTML = '<p class="qs-info">جارٍ البحث في القرآن…</p>'; await loadQuranText(); await loadAyatData(); buildAyatIndex(); }
    if (normalizeAr(document.getElementById("homeSearch")?.value || "") !== nq) return;
    let qq = normQuran(q.trim());
    if (!/\s/.test(q.trim()) && /^ال/.test(q.trim()) && qq.length > 3) qq = qq.replace(/^ل/, "");
    const hits = [];
    for (let i = 0; i < quranTextNorm.length; i++) if (quranTextNorm[i].includes(qq)) hits.push(i);
    qSec.innerHTML = "";
    const els = addGroup("quran", "القرآن الكريم", hits, (list, next) => {
      next.forEach(i => {
        const [s, a] = quranText[i];
        const p = recite.index ? recite.index[s * 1000 + a] : null;
        const d = document.createElement("div"); d.className = "qs-item qs-img";
        d.innerHTML = `${mushafCrops([[s, a]], { noCaption: true })}<span class="qs-ref">سورة ${quranSurahs[s - 1].n} · الآية ${toArabicDigits(a)}${p ? " · صفحة " + toArabicDigits(p) : ""}</span>`;
        if (p) { d.style.cursor = "pointer"; d.onclick = () => openMushaf(p); }
        list.appendChild(d);
      });
    });
    if (els) els.forEach(e => qSec.appendChild(e));
    total += hits.length;
  } catch (e) { qSec.innerHTML = ""; }
  cnt.textContent = total ? `${toArabicDigits(total)} نتيجة` : "";
  if (!total) {
    const safe = String(q).replace(/[<>&"']/g, "");
    const sug = searchSuggestions(nq);
    const em = document.createElement("div"); em.className = "empty-state search-empty";
    em.innerHTML = `<b>لا توجد نتائج لـ «${safe}»</b>` + (sug.length ? `<span>هل تقصد:</span><div class="sug-chips">${sug.map(x => `<button type="button" class="ff-btn" data-q="${x.replace(/"/g, "")}">${x}</button>`).join("")}</div>` : `<span>جرّب كلمة أقصر أو بدون «ال».</span>`);
    em.querySelectorAll(".sug-chips button").forEach(b => b.onclick = () => { const i = document.getElementById("homeSearch"); if (i) i.value = b.dataset.q; doHomeSearch(b.dataset.q); });
    box.appendChild(em);
  }
}

/* =========================================================
   📘 أسماء الله الحسنى (شرح محمد مصطفى) من البيانات
   ========================================================= */
function loadAsma2(){
  const c = document.getElementById("asma2Content");
  if (!c || c.dataset.ready) return;
  c.innerHTML = "";
  asma2Data.forEach((it, i) => {
    const full = `المعنى: ${it.meaning}\n\nالورود: ${it.occurrence}\n\nالشاهد:\n${it.evidence.join("\n")}`;
    const body = document.createElement("div");
    const m = document.createElement("div"); m.className = "hadith-text";
    m.innerHTML = "<b>المعنى:</b> "; m.append(it.meaning);
    const o = document.createElement("div"); o.className = "asma-occ";
    o.innerHTML = "<b>الورود:</b> "; o.append(it.occurrence);
    const ay = document.createElement("div"); ay.className = "asma-ayah";
    it.evidence.forEach(line => { const d = document.createElement("div"); d.className = "asma-ev"; d.textContent = line; ay.appendChild(d); });
    body.append(m, o, ay);
    c.appendChild(makeAsmaCard({ i, name: it.name, body, src: "أسماء الله الحسنى لمحمد مصطفى",
      copy: () => copyAsmaText(it.name, full, it.author),
      img: () => shareAsmaImage(it.name, it.meaning, ASMA2_BOOK, { occ: it.occurrence, ev: it.evidence }),
      fav: { text: `${it.name}\n${it.meaning}`, source: "محمد مصطفى", type: "أسماء الله الحسنى" }, view: "asma2" }));
  });
  c.dataset.ready = "1";
}

/* بطاقة اسم من أسماء الله الحسنى بنفس تنسيق بطاقات الفضائل */
function makeAsmaCard(o){
  const card = document.createElement("div");
  card.className = "hadith-card asma-unified";
  card.dataset.rid = o.view + ":" + o.i;
  card.dataset.rlabel = o.name;
  const h = document.createElement("h3");
  h.className = "fadail-sec asma-head";
  h.innerHTML = '<span class="fs-title"></span><small class="fs-count"></small>';
  h.querySelector(".fs-title").textContent = o.name;
  h.querySelector(".fs-count").textContent = currentLang() === "en" ? String(o.i + 1) : toArabicDigits(o.i + 1);
  card.append(h, o.body);
  if (o.src){ const s = document.createElement("div"); s.className = "hadith-source"; s.textContent = o.src; card.appendChild(s); }
  const tools = document.createElement("div"); tools.className = "card-tools";
  const cb = document.createElement("button"); cb.className = "mini-btn"; cb.textContent = "📋 نسخ / مشاركة"; cb.onclick = o.copy;
  const ib = document.createElement("button"); ib.className = "mini-btn"; ib.textContent = "📸 صورة"; ib.onclick = o.img;
  tools.append(cb, ib, makeStar(o.fav));
  card.appendChild(tools);
  return card;
}
function toArabicDigits(n){ return String(n).replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[d]); }

/* =================================================
   🌐 Vanilla Hash Router (الأساسي)
   ================================================= */

function navigate(id) {
  if (!id) {
    location.hash = "home";
    return;
  }

  const current = location.hash.replace("#","");

  if (current !== id) {
    location.hash = id;
  }
}

function handleRoute() {
  const route = location.hash.replace("#", "");
  if (route === "asma2") { location.replace("#names"); return; } // القسم حُذف مؤقتًا
  if (route === "about") { location.replace("#settings"); setTimeout(() => { try { const d = [...document.querySelectorAll("#settings details")].find(x => /عن التطبيق|About/.test(x.querySelector("summary")?.textContent || "")); if (d) { d.open = true; d.scrollIntoView({ block: "start" }); } } catch (e) {} }, 250); return; } // «عن التطبيق» قسم داخل الإعدادات
  if (route === "more") { location.replace("#home"); setTimeout(() => { try { openMoreSheet(); } catch (e) {} }, 120); return; } // «المزيد» نافذة وليست صفحة
  setActiveNav(route);
  document.body.classList.toggle("tsb-mode", route === "tasbeeh");

  // 📖 قارئ المصحف
  if (route.startsWith("mushaf-")) {
    const mp = parseInt(route.slice(7), 10);
    setTimeout(() => showMushafReader(mp), 0); // بعد تعريف متغيرات المصحف
    return;
  }
  const mr = document.getElementById("mushafReader");
  if (mr && !mr.classList.contains("hidden")) {
    try { if (recite.active) stopRecite(); } catch (e) {}
    mr.classList.add("hidden");
    document.body.classList.remove("mushaf-open");
  }

  // ✅ الصفحة الرئيسية
  if (!route || route === "home") {
    backHome();
    return;
  }

  // ✅ روابط أقسام الفضائل القديمة: صفحة واحدة ثم الانتقال إلى القسم
  if (route === "fadail-akhlaq") { location.replace("#adab"); return; }
  if (route === "fadail-salahWarn") { location.replace("#tarhib"); return; }
  // 🔗 رابط مباشر لحديث: #h-<الصفحة>-<القسم>-<الرقم>
  if (/^h-(fadail|qdhikr|adab|tarhib)-[\w]+-\d+$/.test(route)) {
    const [pg, cat, n] = ridMove(route.slice(2).split("-").join(":")).split(":");
    openView(pg);
    setTimeout(() => openHadithLink(pg, cat, +n), 350);
    return;
  }
  // 🔗 رابط مباشر لباب من حصن المسلم: #hisnb-<رقم الباب>
  // الروابط القديمة #hisn-<رقم> كانت بترقيب المختارات السابق، فتُحوَّل إلى الباب نفسه في الكتاب الكامل
  if (/^hisnb?-\d+$/.test(route)) {
    const HISN_OLD = [1, 6, 9, 12, 15, 16, 17, 18, 19, 22, 23, 24, 26, 31, 34, 35, 36, 38, 39, 40, 41, 42, 45, 46, 48, 49, 51, 53, 54, 55, 57, 60, 61, 63, 64, 65, 66, 70, 71, 72, 74, 75, 76, 77, 81, 82, 88, 90, 96, 102, 103, 104, 105, 107, 108, 109, 110, 112, 113, 115, 116, 118, 120, 121, 122, 124, 126, 127, 129, 130, 132];
    const n = +route.split("-")[1];
    const i = route.startsWith("hisnb-") ? n : (HISN_OLD[n] ?? n);
    openView("hisn");
    setTimeout(() => { ensureHisn().then(() => { renderHisn(); hisnOpenChapter(i); }).catch(() => {}); }, 60);
    return;
  }
  // 📗 صحيح البخاري: #bukhari-<رقم الكتاب> أو #bukhari-<رقم الكتاب>-<رقم الحديث>
  { const m = route.match(/^bukhari-(\d+)(?:-(\d+))?$/);
    if (m) { openView("bukhari"); renderBukhari(); setTimeout(() => bkOpenBook(+m[1], m[2] ? +m[2] : 0), 30); return; } }
  if (route.startsWith("fadail-")) {
    const sec = route.slice(7), pg = hpageOfCat(sec);
    openView(pg);
    setTimeout(() => scrollToFadail(sec, true, pg), 350);
    return;
  }

  // ✅ صفحات خاصة لها منطق مستقل
  if (route === "morning") { openMorning(); return; }
  if (route === "evening") { openEvening(); return; }
  if (route === "prayer")  { openPrayer();  return; }
  if (route === "sleep")   { openSleep();   return; }

  // ✅ باقي الصفحات
  openView(route);
}

// ✅ الاستماع لتغير الرابط
// (مسجَّل في أعلى الملف حتى يعمل التنقل دائمًا)
   
   /* =========================
   أدوات مساعدة
   ========================= */

function escapeQuotes(str) {
  return String(str)
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\"');
}

function wrapText(ctx, text, maxWidth) {
  const words = String(text).replace(/\s*\n\s*/g, " ").split(" ");
  const lines = [];
  let line = "";

  words.forEach(word => {
    const test = line + word + " ";
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line.trim());
      line = word + " ";
    } else {
      line = test;
    }
  });

  if (line) lines.push(line.trim());
  return lines;
}

/* =========================
   نسخ نص (صامت تمامًا)
   ========================= */

function copyToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    // ✅ الطريقة الحديثة (آمن)
    navigator.clipboard.writeText(text)
      .then(() => {
        // ✅ رسالة نجاح (اختياري)
        if (typeof showToast === "function") {
          showToast("تم النسخ ✅");
        }
      })
      .catch(() => {
        fallbackCopy(text);
      });
  } else {
    // ✅ fallback للأجهزة القديمة
    fallbackCopy(text);
  }
}

function fallbackCopy(text) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();

  try {
    document.execCommand("copy");

    // ✅ رسالة نجاح (اختياري)
    if (typeof showToast === "function") {
      showToast("تم النسخ ✅");
    }
  } catch (err) {
    console.error("فشل النسخ", err);
  }

  document.body.removeChild(ta);
}

/* =========================
   عرض أسماء الله الحسنى
   ========================= */

function renderAsmaCards() {
  const container = document.getElementById("asmaContainer");
  if (!container || !Array.isArray(asmaAllah) || container.dataset.ready) return;
  container.innerHTML = "";
  asmaAllah.forEach((item, i) => {
    const body = document.createElement("div");
    body.className = "hadith-text";
    body.style.whiteSpace = "pre-line";
    body.textContent = item.description;
    container.appendChild(makeAsmaCard({ i, name: item.name, body, src: "",
      copy: () => copyAsmaText(item.name, item.description, item.source || ""),
      img: () => shareAsmaImage(item.name, item.description, item.source || ""),
      fav: { text: `${item.name}\n${item.description}`, source: "شرح السعدي", type: "أسماء الله الحسنى" }, view: "names" }));
  });
  container.dataset.ready = "1";
}

/* =========================
   نسخ النص (بدون اسم موقع)
   ========================= */

function copyAsmaText(name, text, source) {
  const fullText =
`${name}

${text}

${source || ""}`.trim();

  handleDuaCopy("أسماء الله الحسنى\n\n" + fullText, "أسماء الله الحسنى");
}

/* =========================
   صورة Canvas (مختصرة)
   ========================= */

function shareAsmaImage(name, text, source, extra) {
  shareCardImage({ kind: "asma", name, text, source, ...(extra || {}) });
}

    /* =========================
   🤲 نسخ / مشاركة الدعاء
   ========================= */

/* رابط مباشر للقسم الحالي يُضاف للمشاركة، ليفتح المستلم نفس القسم في التطبيق */
function appShareLink(){
  const base = location.origin + location.pathname.replace(/index\.html$/, "");
  const h = location.hash && location.hash !== "#home" ? location.hash : "";
  return base + h;
}
function withAppLink(text){
  const t = String(text || "");
  if (/https?:\/\//.test(t) || !/^https?:/.test(location.protocol)) return t;
  return t + "\n\n📲 " + appShareLink();
}
/* الواجهة الإنجليزية: إلحاق الترجمة بالنص المشارَك (العربي يبقى كما هو) */
function withEnTrans(text){
  try {
    if (typeof currentLang !== "function" || currentLang() !== "en") return text;
    const parts = String(text).split(/\n{2,}/);
    for (const seg of parts) {
      const cands = [seg, seg.replace(/^[^\n]*:\n/, ""), seg.replace(/^[^\n]*\n/, "")];
      for (const c of cands) {
        const v = c && c.length > 8 ? enForText(c) : null;
        if (!v) continue;
        const lab = v[2] === true ? "Translation of the full hadith" : (typeof v[2] === "string" ? v[2] : "English translation");
        const add = "— " + lab + " —\n" + v[0] + (v[1] ? "\n(" + v[1] + ")" : "");
        if (parts.length > 1 && /^https?:\/\//.test(parts[parts.length - 1].trim())) { const last = parts.pop(); return parts.join("\n\n") + "\n\n" + add + "\n\n" + last; }
        return text + "\n\n" + add;
      }
    }
  } catch (e) {}
  return text;
}
function handleDuaCopy(text, title){
  text = withAppLink(withEnTrans(text));

  // ✅ محاولة المشاركة أولًا
  if (navigator.share) {
    navigator.share({
      title: title || "القرآن الكريم والسنة النبوية",
      text: text
    }).catch(err => {
      // ✅ إذا فشلت المشاركة (وليس إلغاء المستخدم) → نسخ تلقائي
      if (err && err.name !== "AbortError") copyToClipboard(text);
    });
    return;
  }

  // ✅ نسخ مباشر (للمتصفحات التي لا تدعم المشاركة)
  copyToClipboard(text);
}

function showToast(message = "تم النسخ") {
  const toast = document.getElementById("toast");
  if (!toast) return;

  toast.textContent = message;

  // ✅ إعادة تشغيل الأنيميشن إذا كان شغال
  toast.classList.remove("show");
  void toast.offsetWidth;

  toast.classList.add("show");

  setTimeout(() => {
    toast.classList.remove("show");
  }, 1500);
}


/* ===== حساب مواقيت الصلاة داخل الجهاز — بدون إنترنت =====
   الطريقة تُختار تلقائيًا حسب الدولة (أم القرى للسعودية)، ويمكن تغييرها من الإعدادات */
const PRAYER_METHODS = {
  UmmAlQura:   { f:18.5, im:90, ram:120 },
  MWL:         { f:18,   i:17,   adj:{ dhuhr:1 } },
  Egyptian:    { f:19.5, i:17.5, adj:{ dhuhr:1 } },
  Karachi:     { f:18,   i:18,   adj:{ dhuhr:1 } },
  ISNA:        { f:15,   i:15,   adj:{ dhuhr:1 } },
  Dubai:       { f:18.2, i:18.2, adj:{ sunrise:-3, dhuhr:3, asr:3, maghrib:3 } },
  Kuwait:      { f:18,   i:17.5 },
  Qatar:       { f:18,   im:90 },
  Singapore:   { f:20,   i:18,   adj:{ dhuhr:1 } },
  Turkey:      { f:18,   i:17,   adj:{ sunrise:-7, dhuhr:5, asr:4, maghrib:7 } }
};
const PRAYER_METHOD_CC = {
  SA:"UmmAlQura", YE:"UmmAlQura", OM:"UmmAlQura", BH:"UmmAlQura",
  AE:"Dubai", KW:"Kuwait", QA:"Qatar",
  EG:"Egyptian", SD:"Egyptian", SY:"Egyptian", LB:"Egyptian", LY:"Egyptian",
  PK:"Karachi", IN:"Karachi", BD:"Karachi", AF:"Karachi",
  US:"ISNA", CA:"ISNA",
  SG:"Singapore", MY:"Singapore", ID:"Singapore", BN:"Singapore",
  TR:"Turkey"
};
const HANAFI_CC = ["PK","IN","BD","AF","TR","UZ","TJ","KZ","KG","TM","AZ"];
function prayerSettings(cc){
  let m = localStorage.getItem("prayerMethod") || "auto";
  if (!PRAYER_METHODS[m]) m = PRAYER_METHOD_CC[cc] || (cc ? "MWL" : "UmmAlQura");
  let a = localStorage.getItem("prayerAsr") || "auto";
  const asr = a === "hanafi" ? 2 : a === "std" ? 1 : (HANAFI_CC.indexOf(cc) >= 0 ? 2 : 1);
  return { method: m, asr };
}
function calcPrayerTimes(lat, lon, date, isRamadan, opt){
  opt = opt || {};
  const M = PRAYER_METHODS[opt.method] || PRAYER_METHODS.UmmAlQura;
  const asrF = opt.asr === 2 ? 2 : 1;
  const d = new Date(date);
  const tz = -d.getTimezoneOffset() / 60;
  const R = Math.PI / 180;
  const sin = x => Math.sin(x * R), cos = x => Math.cos(x * R), tan = x => Math.tan(x * R);
  const asin = x => Math.asin(x) / R, acos = x => Math.acos(Math.max(-1, Math.min(1, x))) / R, atan2 = (y, x) => Math.atan2(y, x) / R;
  const fix = (a, b) => { a = a - b * Math.floor(a / b); return a < 0 ? a + b : a; };
  let y = d.getFullYear(), m = d.getMonth() + 1; const day = d.getDate();
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
  const jDate = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + B - 1524.5 - lon / (15 * 24);
  function sun(jd){
    const D = jd - 2451545.0;
    const g = fix(357.529 + 0.98560028 * D, 360), q = fix(280.459 + 0.98564736 * D, 360);
    const L = fix(q + 1.915 * sin(g) + 0.020 * sin(2 * g), 360);
    const e = 23.439 - 0.00000036 * D;
    const RA = atan2(cos(e) * sin(L), cos(L)) / 15;
    return { decl: asin(sin(e) * sin(L)), eqt: q / 15 - fix(RA, 24) };
  }
  const midDay = t => fix(12 - sun(jDate + t).eqt, 24);
  // تُعيد NaN إذا لم تبلغ الشمس هذه الزاوية (العروض العليا صيفًا)
  const angleTime = (angle, t, ccw) => {
    const decl = sun(jDate + t).decl, noon = midDay(t);
    const c = (-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat));
    if (c < -1 || c > 1) return NaN;
    const T = acos(c) / 15;
    return noon + (ccw ? -T : T);
  };
  const asrTime = (factor, t) => {
    const decl = sun(jDate + t).decl;
    const ang = -(Math.atan(1 / (factor + tan(Math.abs(lat - decl)))) / R);
    return angleTime(ang, t);
  };
  // تقدير أولي ثم دورتان لتدقيق الحساب
  let t = { fajr:5, sunrise:6, dhuhr:12, asr:13, maghrib:18, isha:20 };
  for (let i = 0; i < 2; i++) {
    const p = k => (isFinite(t[k]) ? t[k] : { fajr:5, isha:20 }[k]) / 24;
    t = {
      fajr: angleTime(M.f, p("fajr"), true),
      sunrise: angleTime(0.833, p("sunrise"), true),
      dhuhr: midDay(p("dhuhr")),
      asr: asrTime(asrF, p("asr")),
      maghrib: angleTime(0.833, p("maghrib")),
      isha: M.i ? angleTime(M.i, p("isha")) : NaN
    };
  }
  // العروض العليا: إذا تعذّر الفجر أو العشاء، أو تجاوزا جزءًا من الليل، يُقدَّران بجزء من الليل (تلقائيًا)
  const portion = Math.abs(lat) > 48 ? 1 / 7 : 1 / 2;
  if (isFinite(t.sunrise) && isFinite(t.maghrib)) {
    const night = 24 - (t.maghrib - t.sunrise);
    const fSafe = t.sunrise - portion * night;
    if (!isFinite(t.fajr) || t.fajr < fSafe) t.fajr = fSafe;
    if (M.i) { const iSafe = t.maghrib + portion * night; if (!isFinite(t.isha) || t.isha > iSafe) t.isha = iSafe; }
  }
  const adj = h => h + tz - lon / 15;
  const out = {};
  for (const k in t) out[k] = adj(t[k]);
  if (!M.i) out.isha = out.maghrib + ((isRamadan && M.ram) ? M.ram : M.im) / 60;
  const ad = M.adj || {};
  for (const k in ad) out[k] += ad[k] / 60;
  const hm = h => {
    if (!isFinite(h)) return "--:--";
    let mins = Math.round(fix(h, 24) * 60) % 1440;
    return String(Math.floor(mins / 60)).padStart(2, "0") + ":" + String(mins % 60).padStart(2, "0");
  };
  return { Fajr: hm(out.fajr), Sunrise: hm(out.sunrise), Dhuhr: hm(out.dhuhr), Asr: hm(out.asr), Maghrib: hm(out.maghrib), Isha: hm(out.isha) };
}
function isRamadanDate(d){ try { const n = hijriNum(d); return !!n && n.m === 9; } catch (e) { return false; } }
/* ===== مكان المواقيت: مدينة يختارها المستخدم، أو موقعه عند الضغط على «استخدام موقعي»،
   وإلا تقدير مبدئي من المنطقة الزمنية للجوال (دون طلب إذن الموقع) ===== */
function tzName(){ try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { return ""; } }
function tzPlace(){
  const r = (typeof TZ_PLACES !== "undefined") && TZ_PLACES[tzName()];
  return r ? { n: r[0], e: r[1], cc: r[2], lat: r[3], lon: r[4], src: "tz" } : null;
}
const isLoc = v => isObj(v) && typeof v.lat === "number" && typeof v.lon === "number" && isFinite(v.lat) && isFinite(v.lon);
function getPlace(){
  const p = lsJSON("prayerPlace", null, isLoc);
  if (p) return p;
  const g = lsJSON("lastLoc", null, isLoc);          // من سمح بالموقع سابقًا يبقى موقعه كما هو
  if (g) {
    const t = tzPlace(), m = { lat: g.lat, lon: g.lon, cc: g.cc || (t && t.cc) || "", src: "gps", tz: tzName() };
    try { localStorage.setItem("prayerPlace", JSON.stringify(m)); } catch (e) {}   // تُحفظ المنطقة الزمنية لمعرفة السفر لاحقًا
    return m;
  }
  return tzPlace();
}
function setPlace(p){
  p.tz = tzName();
  try {
    localStorage.setItem("prayerPlace", JSON.stringify(p));
    if (p.src !== "tz") localStorage.setItem("lastLoc", JSON.stringify({ lat: p.lat, lon: p.lon }));
  } catch (e) {}
  afterPlaceChange();
}
function afterPlaceChange(){
  prayerMemo = null;
  const v = document.getElementById("prayersTime");
  if (v && !v.classList.contains("hidden")) getPrayerTimes();
  try { renderQibla(); } catch (e) {}
  try { renderOccasionBar(); } catch (e) {}
}
function placeName(p){
  if (!p) return "";
  const en = currentLang() === "en";
  if (p.n || p.e) return en ? (p.e || p.n) : (p.n || p.e);
  return en ? "My location" : "موقعي الحالي";
}
var prayerMemo = null;
/* مواقيت اليوم من المكان المحفوظ، وتُحفظ لبقية أجزاء التطبيق */
function prayerTimesFor(loc, date){
  const d = date || new Date();
  const st = prayerSettings(loc.cc);
  const t = applyPrayerAdj(calcPrayerTimes(loc.lat, loc.lon, d, isRamadanDate(d), st));
  if (!date) {
    try {
      localStorage.setItem("lastPrayerTimes", JSON.stringify(t));
      localStorage.setItem("lastPrayerDate", d.toDateString());
    } catch (e) {}
  }
  return t;
}
function getCachedPrayers(){
  try {
    const p = getPlace();
    if (!p) return lsJSON("lastPrayerTimes", null, isObj);
    const key = [p.lat, p.lon, p.cc, localStorage.getItem("prayerMethod"), localStorage.getItem("prayerAsr"), localStorage.getItem("prayerAdj"), new Date().toDateString()].join("|");
    if (prayerMemo && prayerMemo.key === key) return prayerMemo.t;
    const t = prayerTimesFor(p);
    prayerMemo = { key, t };
    return t;
  }
  catch(e){ return null; }
}
function renderPlaceLine(p){
  const el = document.getElementById("placeLine");
  if (!el) return;
  const en = currentLang() === "en", L = (a, e) => en ? e : a;
  el.innerHTML = "";
  const nm = document.createElement("span"); nm.className = "pl-name";
  nm.textContent = (p ? placeName(p) : L("لم تُحدَّد مدينة", "No city selected"));
  const ch = document.createElement("span"); ch.className = "pl-change"; ch.textContent = L("تغيير", "Change");
  el.append(nm, ch);
  const note = document.getElementById("placeNote");
  if (note) {
    // من سافر وتغيّرت ساعة جواله إلى منطقة زمنية أخرى: تنبيه لتحديث المدينة (دون طلب الموقع تلقائيًا)
    const moved = !!(p && p.src !== "tz" && p.tz && tzName() && p.tz !== tzName());
    note.hidden = !(p && (p.src === "tz" || moved));
    note.classList.toggle("travel", moved);
    note.onclick = moved ? openPlaceSheet : null;
    note.textContent = moved
      ? L("يبدو أنك في منطقة زمنية أخرى — اضغط هنا لتحديث مدينتك", "You seem to be in another time zone — tap here to update your city")
      : L("مواقيت تقريبية حسب " + placeName(p) + " — اختر مدينتك", "Approximate times for " + placeName(p) + " — choose your city");
  }
}
function getPrayerTimes() {
  const status = document.getElementById("locationStatus");
  const box = document.getElementById("prayerTimesBox");
  const place = getPlace();
  renderPlaceLine(place);
  // المواقيت تُحسب داخل الجوال فلا تحتاج إنترنت، ولا يُطلب الموقع إلا عند الضغط على «استخدام موقعي»
  if (place) { showPrayerTimes(prayerTimesFor(place)); return; }
  if (box) box.classList.add("hidden");
  if (status) { status.style.display = "block"; status.textContent = currentLang() === "en" ? "Choose your city to show prayer times" : "اختر مدينتك لعرض المواقيت"; }
}
/* البحث عن مدينة */
const arNorm = s => String(s || "").toLowerCase().replace(/[\u064B-\u0652\u0670\u0640]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/^ال/, "").replace(/[-'’.]/g, " ").replace(/\s+/g, " ").trim();
let cityIdx = null;
function cityIndex(){
  if (cityIdx || typeof CITIES === "undefined") return cityIdx;
  cityIdx = CITIES.map(c => ({ c, a: arNorm(c[0]), e: arNorm(c[1]) }));
  return cityIdx;
}
function countryName(cc){
  try { return new Intl.DisplayNames([currentLang() === "en" ? "en" : "ar"], { type: "region" }).of(cc) || cc; } catch (e) { return cc; }
}
function citySearch(q){
  const idx = cityIndex(); if (!idx) return [];
  const n = arNorm(q);
  if (!n) { const cc = (tzPlace() || {}).cc; return idx.filter(x => x.c[2] === cc).slice(0, 12).map(x => x.c); }
  const pre = [], mid = [];
  for (const x of idx) {
    if (x.a.startsWith(n) || x.e.startsWith(n)) { pre.push(x.c); if (pre.length >= 40) break; }
    else if (mid.length < 40 && (x.a.includes(n) || x.e.includes(n))) mid.push(x.c);
  }
  return pre.concat(mid).slice(0, 40);
}
function nearestCity(lat, lon){
  if (typeof CITIES === "undefined") return null;
  let best = null, bd = Infinity;
  const k = Math.cos(lat * Math.PI / 180);
  for (const c of CITIES) { const dy = c[3] - lat, dx = (c[4] - lon) * k, d = dy * dy + dx * dx; if (d < bd) { bd = d; best = c; } }
  return best ? { c: best, km: Math.sqrt(bd) * 111 } : null;
}
function openPlaceSheet(){
  const en = currentLang() === "en", L = (a, e) => en ? e : a;
  const w = document.createElement("div");
  w.className = "place-sheet";
  w.innerHTML = '<button type="button" class="mini-btn primary pl-gps"></button>' +
    '<div class="hisn-search"><input type="search" class="pl-q" autocomplete="off"></div>' +
    '<div class="pl-list" role="list"></div><p class="pl-hint"></p>';
  const gps = w.querySelector(".pl-gps"), q = w.querySelector(".pl-q"), list = w.querySelector(".pl-list"), hint = w.querySelector(".pl-hint");
  gps.textContent = L("استخدام موقعي", "Use my location");
  q.placeholder = L("ابحث عن مدينتك", "Search for your city");
  q.setAttribute("aria-label", q.placeholder);
  hint.textContent = L("يُطلب إذن الموقع مرة واحدة عند الضغط على «استخدام موقعي» فقط.", "Location permission is requested only when you tap “Use my location”.");
  const draw = () => {
    const res = citySearch(q.value);
    list.innerHTML = "";
    if (typeof CITIES === "undefined") { list.textContent = L("جارٍ التحميل…", "Loading…"); return; }
    if (!res.length) { const p = document.createElement("p"); p.className = "pl-empty"; p.textContent = L("لا توجد نتائج — جرّب اسمًا آخر أو أقرب مدينة كبيرة.", "No results — try another name or the nearest large city."); list.appendChild(p); return; }
    res.forEach(c => {
      const b = document.createElement("button"); b.type = "button"; b.className = "pl-item"; b.setAttribute("role", "listitem");
      const s1 = document.createElement("span"); s1.className = "pl-c"; s1.textContent = en ? c[1] : (c[0] || c[1]);
      const s2 = document.createElement("span"); s2.className = "pl-k"; s2.textContent = countryName(c[2]);
      b.append(s1, s2);
      b.onclick = () => { closeSheet(); setPlace({ n: c[0] || "", e: c[1], cc: c[2], lat: c[3], lon: c[4], src: "city" }); };
      list.appendChild(b);
    });
  };
  q.oninput = draw;
  gps.onclick = useMyLocation;
  openSheet(L("اختر مدينتك", "Choose your city"), w);
  draw();
  loadScriptOnce("js/cities.js").then(draw).catch(() => { list.textContent = L("تعذّر تحميل قائمة المدن", "Could not load the city list"); });
}
function useMyLocation(){
  const en = currentLang() === "en", L = (a, e) => en ? e : a;
  if (!navigator.geolocation) { alertSoft(L("جهازك لا يدعم تحديد الموقع", "Your device does not support location")); return; }
  const btn = document.querySelector(".pl-gps"); if (btn) { btn.disabled = true; btn.textContent = L("جارٍ تحديد موقعك…", "Locating…"); }
  navigator.geolocation.getCurrentPosition(pos => {
    const lat = pos.coords.latitude, lon = pos.coords.longitude;
    const done = () => {
      const nc = nearestCity(lat, lon), t = tzPlace();
      const near = nc && nc.km <= 40;
      closeSheet();
      setPlace({ n: near ? (nc.c[0] || "") : "", e: near ? nc.c[1] : "", cc: nc ? nc.c[2] : ((t && t.cc) || ""), lat, lon, src: "gps" });
    };
    loadScriptOnce("js/cities.js").then(done, done);
  }, () => {
    if (btn) { btn.disabled = false; btn.textContent = L("استخدام موقعي", "Use my location"); }
    alertSoft(L("لم يُسمح بتحديد الموقع — يمكنك البحث عن مدينتك بدلًا من ذلك", "Location was not allowed — you can search for your city instead"));
  }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 30 * 60 * 1000 });
}
/* تعديل يدوي بالدقائق لكل صلاة (لمن يتّبع جدول مسجده) — الافتراضي صفر */
const PRAYER_ADJ_KEYS = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"];
function getPrayerAdj(){
  const v = lsJSON("prayerAdj", {}, isObj), o = {};
  PRAYER_ADJ_KEYS.forEach(k => { const n = parseInt(v[k], 10); o[k] = isFinite(n) ? Math.max(-30, Math.min(30, n)) : 0; });
  return o;
}
function applyPrayerAdj(t){
  const a = getPrayerAdj();
  PRAYER_ADJ_KEYS.forEach(k => {
    if (!a[k] || !t[k] || t[k] === "--:--") return;
    const m = ((toMinutes(t[k]) + a[k]) % 1440 + 1440) % 1440;
    t[k] = String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  });
  return t;
}
function prayerAdjLabel(){
  const a = getPrayerAdj(), n = PRAYER_ADJ_KEYS.filter(k => a[k]).length, en = currentLang() === "en";
  return n ? (en ? n + " adjusted" : "معدّل: " + n) : (en ? "No adjustment" : "بدون تعديل");
}
function openPrayerAdjSheet(){
  const en = currentLang() === "en", L = (a, e) => en ? e : a;
  const names = { Fajr: L("الفجر", "Fajr"), Sunrise: L("الشروق", "Sunrise"), Dhuhr: L("الظهر", "Dhuhr"), Asr: L("العصر", "Asr"), Maghrib: L("المغرب", "Maghrib"), Isha: L("العشاء", "Isha") };
  const a = getPrayerAdj();
  const w = document.createElement("div"); w.className = "padj";
  const intro = document.createElement("p"); intro.className = "padj-note";
  intro.textContent = L("إن اختلفت مواقيت مسجدك، زِد أو أنقص دقائق كل صلاة حتى تطابقه.", "If your mosque's timetable differs, add or subtract minutes for each prayer to match it.");
  w.appendChild(intro);
  const save = () => { try { localStorage.setItem("prayerAdj", JSON.stringify(a)); } catch (e) {} afterPlaceChange(); const b = document.getElementById("prayerAdjBtn"); if (b) b.textContent = prayerAdjLabel(); };
  const setV = (el, n) => { el.innerHTML = ""; const b = document.createElement("bdi"); b.dir = "ltr"; b.textContent = (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n); el.append(b, " " + L("د", "min")); };
  PRAYER_ADJ_KEYS.forEach(k => {
    const row = document.createElement("div"); row.className = "padj-row";
    const nm = document.createElement("span"); nm.className = "padj-name"; nm.textContent = names[k];
    const minus = document.createElement("button"); minus.type = "button"; minus.className = "padj-b"; minus.textContent = "−"; minus.setAttribute("aria-label", L("إنقاص دقيقة", "Minus one minute"));
    const val = document.createElement("span"); val.className = "padj-v"; setV(val, a[k]);
    const plus = document.createElement("button"); plus.type = "button"; plus.className = "padj-b"; plus.textContent = "+"; plus.setAttribute("aria-label", L("زيادة دقيقة", "Plus one minute"));
    const step = d => { a[k] = Math.max(-30, Math.min(30, a[k] + d)); setV(val, a[k]); save(); };
    minus.onclick = () => step(-1); plus.onclick = () => step(1);
    const ctl = document.createElement("span"); ctl.className = "padj-ctl"; ctl.append(minus, val, plus);
    row.append(nm, ctl); w.appendChild(row);
  });
  const reset = document.createElement("button"); reset.type = "button"; reset.className = "mini-btn padj-reset"; reset.textContent = L("إرجاع الكل إلى صفر", "Reset all to zero");
  reset.onclick = () => { PRAYER_ADJ_KEYS.forEach(k => a[k] = 0); w.querySelectorAll(".padj-v").forEach(v => setV(v, 0)); save(); };
  w.appendChild(reset);
  openSheet(L("تعديل المواقيت بالدقائق", "Adjust times by minutes"), w);
}
function setPrayerOpt(key, v){
  try { if (v === "auto") localStorage.removeItem(key); else localStorage.setItem(key, v); } catch (e) {}
  afterPlaceChange();
}
function loadCachedPrayerTimes(msg = "تم عرض آخر مواقيت محفوظة") {
  const status = document.getElementById("locationStatus");
  const cached = localStorage.getItem("lastPrayerTimes");

  if (cached) {
    showPrayerTimes(JSON.parse(cached));
    status.textContent = msg;
  } else {
    status.textContent = "لا توجد مواقيت صلاة محفوظة";
  }
}

function showPrayerTimes(t) {
  document.getElementById("fajr").textContent = formatTime12(t.Fajr);
  document.getElementById("dhuhr").textContent = formatTime12(t.Dhuhr);
  document.getElementById("asr").textContent = formatTime12(t.Asr);
  document.getElementById("maghrib").textContent = formatTime12(t.Maghrib);
  document.getElementById("isha").textContent = formatTime12(t.Isha);
  document.getElementById("sunrise").textContent = t.Sunrise ? formatTime12(t.Sunrise) : "—";

  document.getElementById("locationStatus").style.display = "none";
  document.getElementById("prayerTimesBox").classList.remove("hidden");

  startPrayerCountdown(t);
}
let prayerTimer = null;
const PRAYER_AR = { Fajr:"الفجر", Dhuhr:"الظهر", Asr:"العصر", Maghrib:"المغرب", Isha:"العشاء" };

function startPrayerCountdown(prayers) {
  const box = document.getElementById("nextPrayerBox");
  if (!box) return;

  box.style.display = "block";
  if (prayerTimer) clearInterval(prayerTimer);

  prayerTimer = setInterval(() => {
    const next = getNextPrayer(prayers);
    document.querySelectorAll("#prayerTimesBox button").forEach(b =>
      b.classList.toggle("next", b.dataset.prayer === next.name));
    next.name = PRAYER_AR[next.name] || next.name;
    const diff = next.time - new Date();

    if (diff <= 0) {
      box.textContent = `حان وقت صلاة ${next.name}`;
      showToast(`حان وقت صلاة ${next.name}`);
      clearInterval(prayerTimer);
      // ✅ بعد دقيقة يبدأ العد للصلاة التي تليها
      setTimeout(() => startPrayerCountdown(prayers), 60000);
      return;
    }

    const h = Math.floor(diff / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);

    // سطران منفصلان حتى تظهر الأيقونة الخطية في أول كل سطر (لا إيموجي ملوّن)
    const en = currentLang() === "en", left = `${h}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
    const l1 = en ? `Next prayer: ${PRAYER_EN[next.name] || next.name}` : `الصلاة القادمة: ${next.name}`;
    const l2 = en ? `In: ${left}` : `بعد: ${left}`;
    let a = box.querySelector(".np-1"), b = box.querySelector(".np-2");
    if (!a || !b) { box.textContent = ""; a = document.createElement("div"); a.className = "np-1"; b = document.createElement("div"); b.className = "np-2"; box.append(a, b); }
    if (a.dataset.t !== l1) { a.dataset.t = l1; a.textContent = l1; }
    b.textContent = l2;
  }, 1000);
}
function getNextPrayer(prayers) {
  const now = new Date();
  const order = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];

  for (let name of order) {
    const [h, m] = prayers[name].split(":").map(Number);
    const t = new Date();
    t.setHours(h, m, 0, 0);

    if (t > now) return { name, time: t };
  }

  const [h, m] = prayers.Fajr.split(":").map(Number);
  const t = new Date();
  t.setDate(t.getDate() + 1);
  t.setHours(h, m, 0, 0);

  return { name: "Fajr", time: t };
}


/* =========================================================
   بناء صفحات «العقيدة والعبادات» من البيانات
   ========================================================= */
const FADAIL_ORDER = ["iman", "tahara", "salah", "jumuah", "siyam", "sadaqa", "hajj"];
const QDHIKR_ORDER = ["quran", "dhikr", "duaa"];
const ADAB_ORDER = ["shamail", "mahasin", "yawmi", "muamalat"];
const TARHIB_ORDER = ["all"];
/* صفحات الأحاديث: العقيدة والعبادات، والأخلاق والآداب والمعاملات (نفس طريقة العرض والبحث) */
const HPAGES = {
  fadail: { data: () => (typeof fadail !== "undefined" ? fadail : []), order: FADAIL_ORDER, pre: "fadail", sec: "fsec-" },
  qdhikr: { data: () => (typeof qdhikr !== "undefined" ? qdhikr : []), order: QDHIKR_ORDER, pre: "qdhikr", sec: "qsec-" },
  adab:   { data: () => (typeof adab !== "undefined" ? adab : []),     order: ADAB_ORDER,   pre: "adab",   sec: "asec-" },
  tarhib: { data: () => (typeof tarhib !== "undefined" ? tarhib : []), order: TARHIB_ORDER, pre: "tarhib", sec: "tsec-", flat: true }
};
/* أسماء الأقسام القديمة تُحوَّل إلى القسم الذي دُمجت فيه */
const FADAIL_ALIAS = { rawatib:"salah", witr:"salah", tatawwu:"siyam", azkarSalah:"dhikr", azkarSabah:"dhikr", azkarNawm:"dhikr", suwar:"quran" };
/* v210: كل مصادر الأحاديث بترتيب الصفحات، والبحث عن قسم في أي صفحة */
function HSRC(){ return Object.keys(HPAGES).map(k => [k, HPAGES[k].data()]); }
function hpageOfCat(id){ id = FADAIL_ALIAS[id] || id; return Object.keys(HPAGES).find(k => HPAGES[k].data().some(c => c.id === id)) || "fadail"; }
function hsecById(id){ id = FADAIL_ALIAS[id] || id; for (const k of Object.keys(HPAGES)) { const c = HPAGES[k].data().find(x => x.id === id); if (c) return c; } return null; }
/* v208: أحاديث انتقلت إلى قسم آخر أو تغيّر ترتيبها (لتبقى الروابط القديمة ومكان القراءة صحيحة) */
const RID_MOVES = {"fadail:suwar:0":"qdhikr:quran:23","fadail:suwar:1":"qdhikr:quran:24","fadail:suwar:2":"qdhikr:quran:25","fadail:suwar:3":"qdhikr:quran:26","fadail:suwar:4":"qdhikr:quran:27","fadail:suwar:5":"qdhikr:quran:28","fadail:suwar:6":"qdhikr:quran:29","fadail:suwar:7":"qdhikr:quran:30","fadail:suwar:8":"qdhikr:quran:31","fadail:suwar:9":"qdhikr:quran:32","fadail:suwar:10":"qdhikr:quran:33","fadail:suwar:11":"qdhikr:quran:34","fadail:salah:2":"fadail:tahara:0","fadail:salah:4":"fadail:tahara:1","fadail:salah:86":"fadail:tahara:7","fadail:salah:7":"fadail:tahara:8","fadail:salah:3":"fadail:tahara:10","fadail:salah:26":"fadail:tahara:11","fadail:salah:6":"fadail:tahara:12","fadail:salah:25":"fadail:tahara:13","fadail:salah:5":"fadail:salah:2","fadail:salah:8":"fadail:salah:3","fadail:salah:9":"fadail:salah:4","fadail:salah:10":"fadail:salah:5","fadail:salah:11":"fadail:salah:6","fadail:salah:12":"fadail:salah:7","fadail:salah:13":"fadail:salah:8","fadail:salah:14":"fadail:salah:9","fadail:salah:15":"fadail:salah:10","fadail:salah:16":"fadail:salah:11","fadail:salah:17":"fadail:salah:12","fadail:salah:18":"fadail:salah:13","fadail:salah:19":"fadail:salah:14","fadail:salah:20":"fadail:salah:15","fadail:salah:21":"fadail:salah:16","fadail:salah:22":"fadail:salah:17","fadail:salah:23":"fadail:salah:18","fadail:salah:24":"fadail:salah:19","fadail:salah:27":"fadail:salah:20","fadail:salah:28":"fadail:salah:21","fadail:salah:29":"fadail:salah:22","fadail:salah:30":"fadail:salah:23","fadail:salah:31":"fadail:salah:24","fadail:salah:32":"fadail:salah:25","fadail:salah:33":"fadail:salah:26","fadail:salah:34":"fadail:salah:27","fadail:salah:35":"fadail:salah:28","fadail:salah:36":"fadail:salah:29","fadail:salah:37":"fadail:salah:30","fadail:salah:38":"fadail:salah:31","fadail:salah:39":"fadail:salah:32","fadail:salah:40":"fadail:salah:33","fadail:salah:41":"fadail:salah:34","fadail:salah:42":"fadail:salah:35","fadail:salah:43":"fadail:salah:36","fadail:salah:44":"fadail:salah:37","fadail:salah:45":"fadail:salah:38","fadail:salah:46":"fadail:salah:39","fadail:salah:47":"fadail:salah:40","fadail:salah:48":"fadail:salah:41","fadail:salah:49":"fadail:salah:42","fadail:salah:50":"fadail:salah:43","fadail:salah:51":"fadail:salah:44","fadail:salah:52":"fadail:salah:45","fadail:salah:53":"fadail:salah:46","fadail:salah:54":"fadail:salah:47","fadail:salah:55":"fadail:salah:48","fadail:salah:56":"fadail:salah:49","fadail:salah:57":"fadail:salah:50","fadail:salah:58":"fadail:salah:51","fadail:salah:59":"fadail:salah:52","fadail:salah:60":"fadail:salah:53","fadail:salah:61":"fadail:salah:54","fadail:salah:62":"fadail:salah:55","fadail:salah:63":"fadail:salah:56","fadail:salah:64":"fadail:salah:57","fadail:salah:65":"fadail:salah:58","fadail:salah:66":"fadail:salah:59","fadail:salah:67":"fadail:salah:60","fadail:salah:68":"fadail:salah:61","fadail:salah:69":"fadail:salah:62","fadail:salah:70":"fadail:salah:63","fadail:salah:71":"fadail:salah:64","fadail:salah:72":"fadail:salah:65","fadail:salah:73":"fadail:salah:66","fadail:salah:74":"fadail:salah:67","fadail:salah:75":"fadail:salah:68","fadail:salah:76":"fadail:salah:69","fadail:salah:77":"fadail:salah:70","fadail:salah:78":"fadail:salah:71","fadail:salah:79":"fadail:salah:72","fadail:salah:80":"fadail:salah:73","fadail:salah:81":"fadail:salah:74","fadail:salah:82":"fadail:salah:75","fadail:salah:83":"fadail:salah:76","fadail:salah:84":"fadail:salah:77","fadail:salah:85":"fadail:salah:78","fadail:salah:87":"fadail:salah:79","fadail:salah:88":"fadail:salah:80","fadail:salah:89":"fadail:salah:81","fadail:salah:90":"fadail:salah:82","fadail:salah:91":"fadail:salah:83","fadail:duaa:0":"qdhikr:duaa:0","fadail:duaa:1":"qdhikr:duaa:1","fadail:duaa:2":"qdhikr:duaa:2","fadail:duaa:3":"qdhikr:duaa:3","fadail:duaa:4":"qdhikr:duaa:4","fadail:duaa:5":"qdhikr:duaa:5","fadail:duaa:6":"qdhikr:duaa:6","fadail:duaa:7":"qdhikr:duaa:7","fadail:duaa:8":"qdhikr:duaa:8","fadail:duaa:9":"qdhikr:duaa:9","fadail:duaa:10":"qdhikr:duaa:10","fadail:duaa:11":"qdhikr:duaa:11","fadail:duaa:12":"qdhikr:duaa:12","fadail:duaa:13":"qdhikr:duaa:13","fadail:duaa:14":"qdhikr:duaa:14","fadail:duaa:15":"qdhikr:duaa:15","fadail:duaa:16":"qdhikr:duaa:16","fadail:duaa:17":"qdhikr:duaa:17","fadail:duaa:18":"qdhikr:duaa:18","fadail:duaa:19":"qdhikr:duaa:19","fadail:duaa:20":"qdhikr:duaa:20","fadail:duaa:21":"qdhikr:duaa:21","fadail:duaa:22":"qdhikr:duaa:22","fadail:duaa:23":"qdhikr:duaa:23","fadail:duaa:24":"qdhikr:duaa:24","fadail:duaa:25":"qdhikr:duaa:25","fadail:duaa:26":"qdhikr:duaa:26","fadail:duaa:27":"qdhikr:duaa:27","fadail:duaa:28":"qdhikr:duaa:28","fadail:duaa:29":"qdhikr:duaa:29","fadail:duaa:30":"qdhikr:duaa:30","fadail:duaa:31":"qdhikr:duaa:31","fadail:duaa:32":"qdhikr:duaa:32","fadail:duaa:33":"qdhikr:duaa:33","fadail:duaa:34":"qdhikr:duaa:34","fadail:duaa:35":"qdhikr:duaa:35","fadail:duaa:36":"qdhikr:duaa:36","fadail:duaa:37":"qdhikr:duaa:37","fadail:duaa:38":"qdhikr:duaa:38","fadail:duaa:39":"qdhikr:duaa:39","fadail:duaa:40":"qdhikr:duaa:40","fadail:duaa:41":"qdhikr:duaa:41","fadail:duaa:42":"qdhikr:duaa:42","fadail:duaa:43":"qdhikr:duaa:43","fadail:duaa:44":"qdhikr:duaa:44","fadail:duaa:45":"qdhikr:duaa:45","fadail:duaa:46":"qdhikr:duaa:46","fadail:duaa:47":"qdhikr:duaa:47","fadail:duaa:48":"qdhikr:duaa:48","fadail:duaa:49":"qdhikr:duaa:49","fadail:duaa:50":"qdhikr:duaa:50","fadail:duaa:51":"qdhikr:duaa:51","fadail:duaa:52":"qdhikr:duaa:52","fadail:duaa:53":"qdhikr:duaa:53","fadail:duaa:54":"qdhikr:duaa:54","fadail:duaa:55":"qdhikr:duaa:55","fadail:quran:0":"qdhikr:quran:0","fadail:quran:1":"qdhikr:quran:1","fadail:quran:2":"qdhikr:quran:2","fadail:quran:3":"qdhikr:quran:3","fadail:quran:4":"qdhikr:quran:4","fadail:quran:5":"qdhikr:quran:5","fadail:quran:6":"qdhikr:quran:6","fadail:quran:7":"qdhikr:quran:7","fadail:quran:8":"qdhikr:quran:8","fadail:quran:9":"qdhikr:quran:9","fadail:quran:10":"qdhikr:quran:10","fadail:quran:11":"qdhikr:quran:11","fadail:quran:12":"qdhikr:quran:12","fadail:quran:13":"qdhikr:quran:13","fadail:quran:14":"qdhikr:quran:14","fadail:quran:15":"qdhikr:quran:15","fadail:quran:16":"qdhikr:quran:16","fadail:quran:17":"qdhikr:quran:17","fadail:quran:18":"qdhikr:quran:18","fadail:quran:19":"qdhikr:quran:19","fadail:quran:20":"qdhikr:quran:20","fadail:quran:21":"qdhikr:quran:21","fadail:quran:22":"qdhikr:quran:22","fadail:quran:23":"qdhikr:quran:23","fadail:quran:24":"qdhikr:quran:24","fadail:quran:25":"qdhikr:quran:25","fadail:quran:26":"qdhikr:quran:26","fadail:quran:27":"qdhikr:quran:27","fadail:quran:28":"qdhikr:quran:28","fadail:quran:29":"qdhikr:quran:29","fadail:quran:30":"qdhikr:quran:30","fadail:quran:31":"qdhikr:quran:31","fadail:quran:32":"qdhikr:quran:32","fadail:quran:33":"qdhikr:quran:33","fadail:quran:34":"qdhikr:quran:34","fadail:dhikr:0":"qdhikr:dhikr:0","fadail:dhikr:1":"qdhikr:dhikr:1","fadail:dhikr:2":"qdhikr:dhikr:2","fadail:dhikr:3":"qdhikr:dhikr:3","fadail:dhikr:4":"qdhikr:dhikr:4","fadail:dhikr:5":"qdhikr:dhikr:5","fadail:dhikr:6":"qdhikr:dhikr:6","fadail:dhikr:7":"qdhikr:dhikr:7","fadail:dhikr:8":"qdhikr:dhikr:8","fadail:dhikr:9":"qdhikr:dhikr:9","fadail:dhikr:10":"qdhikr:dhikr:10","fadail:dhikr:11":"qdhikr:dhikr:11","fadail:dhikr:12":"qdhikr:dhikr:12","fadail:dhikr:13":"qdhikr:dhikr:13","fadail:dhikr:14":"qdhikr:dhikr:14","fadail:dhikr:15":"qdhikr:dhikr:15","fadail:dhikr:16":"qdhikr:dhikr:16","fadail:dhikr:17":"qdhikr:dhikr:17","fadail:dhikr:18":"qdhikr:dhikr:18","fadail:dhikr:19":"qdhikr:dhikr:19","fadail:dhikr:20":"qdhikr:dhikr:20","fadail:dhikr:21":"qdhikr:dhikr:21","fadail:dhikr:22":"qdhikr:dhikr:22","fadail:dhikr:23":"qdhikr:dhikr:23","fadail:dhikr:24":"qdhikr:dhikr:24","fadail:dhikr:25":"qdhikr:dhikr:25","fadail:dhikr:26":"qdhikr:dhikr:26","fadail:dhikr:27":"qdhikr:dhikr:27","fadail:dhikr:28":"qdhikr:dhikr:28","fadail:dhikr:29":"qdhikr:dhikr:29","fadail:dhikr:30":"qdhikr:dhikr:30","fadail:dhikr:31":"qdhikr:dhikr:31","fadail:dhikr:32":"qdhikr:dhikr:32","fadail:dhikr:33":"qdhikr:dhikr:33","fadail:dhikr:34":"qdhikr:dhikr:34","fadail:dhikr:35":"qdhikr:dhikr:35","fadail:dhikr:36":"qdhikr:dhikr:36","fadail:dhikr:37":"qdhikr:dhikr:37","fadail:dhikr:38":"qdhikr:dhikr:38","fadail:dhikr:39":"qdhikr:dhikr:39","fadail:dhikr:40":"qdhikr:dhikr:40","fadail:dhikr:41":"qdhikr:dhikr:41","fadail:dhikr:42":"qdhikr:dhikr:42","fadail:dhikr:43":"qdhikr:dhikr:43","fadail:dhikr:44":"qdhikr:dhikr:44","fadail:dhikr:45":"qdhikr:dhikr:45","fadail:dhikr:46":"qdhikr:dhikr:46","fadail:dhikr:47":"qdhikr:dhikr:47","fadail:dhikr:48":"qdhikr:dhikr:48","fadail:dhikr:49":"qdhikr:dhikr:49","fadail:dhikr:50":"qdhikr:dhikr:50","fadail:dhikr:51":"qdhikr:dhikr:51","fadail:dhikr:52":"qdhikr:dhikr:52","fadail:dhikr:53":"qdhikr:dhikr:53","fadail:dhikr:54":"qdhikr:dhikr:54","fadail:dhikr:55":"qdhikr:dhikr:55","fadail:dhikr:56":"qdhikr:dhikr:56","fadail:dhikr:57":"qdhikr:dhikr:57","fadail:dhikr:58":"qdhikr:duaa:0","fadail:dhikr:59":"qdhikr:duaa:1","fadail:dhikr:60":"qdhikr:duaa:2","fadail:dhikr:61":"qdhikr:duaa:3","fadail:dhikr:62":"qdhikr:duaa:4","fadail:dhikr:63":"qdhikr:duaa:5","fadail:dhikr:64":"qdhikr:duaa:6","fadail:dhikr:65":"qdhikr:duaa:7","fadail:dhikr:66":"qdhikr:duaa:8","fadail:dhikr:67":"qdhikr:duaa:9","fadail:dhikr:68":"qdhikr:duaa:10","fadail:dhikr:69":"qdhikr:duaa:11","fadail:dhikr:70":"qdhikr:duaa:12","fadail:dhikr:71":"qdhikr:duaa:13","fadail:dhikr:72":"qdhikr:duaa:14","fadail:dhikr:73":"qdhikr:duaa:15","fadail:dhikr:74":"qdhikr:duaa:16","fadail:dhikr:75":"qdhikr:duaa:17","fadail:dhikr:76":"qdhikr:duaa:18","fadail:dhikr:77":"qdhikr:duaa:19","fadail:dhikr:78":"qdhikr:duaa:20","fadail:dhikr:79":"qdhikr:duaa:21","fadail:dhikr:80":"qdhikr:duaa:22","fadail:dhikr:81":"qdhikr:duaa:23","fadail:dhikr:82":"qdhikr:duaa:24","fadail:dhikr:83":"qdhikr:duaa:25","fadail:dhikr:84":"qdhikr:duaa:26","fadail:dhikr:85":"qdhikr:duaa:27","fadail:dhikr:86":"qdhikr:duaa:28","fadail:dhikr:87":"qdhikr:duaa:29","fadail:dhikr:88":"qdhikr:duaa:30","fadail:dhikr:89":"qdhikr:duaa:31","fadail:dhikr:90":"qdhikr:duaa:32","fadail:dhikr:91":"qdhikr:duaa:33","fadail:dhikr:92":"qdhikr:duaa:34","fadail:dhikr:93":"qdhikr:duaa:35","fadail:dhikr:94":"qdhikr:duaa:36","fadail:dhikr:95":"qdhikr:duaa:37","fadail:dhikr:96":"qdhikr:duaa:38","fadail:dhikr:97":"qdhikr:duaa:39","fadail:dhikr:98":"qdhikr:duaa:40","fadail:dhikr:99":"qdhikr:duaa:41","fadail:dhikr:100":"qdhikr:duaa:42","fadail:dhikr:101":"qdhikr:duaa:43","fadail:dhikr:102":"qdhikr:duaa:44","fadail:dhikr:103":"qdhikr:duaa:45","fadail:dhikr:104":"qdhikr:duaa:46","fadail:dhikr:105":"qdhikr:duaa:47","fadail:dhikr:106":"qdhikr:duaa:48","fadail:dhikr:107":"qdhikr:duaa:49","fadail:dhikr:108":"qdhikr:duaa:50","fadail:dhikr:109":"qdhikr:duaa:51","fadail:dhikr:110":"qdhikr:duaa:52","fadail:dhikr:111":"qdhikr:duaa:53","fadail:dhikr:112":"qdhikr:duaa:54","fadail:dhikr:113":"qdhikr:duaa:55"};
const ridMove = rid => RID_MOVES[rid] || rid;
function fadailCountLabel(n){
  return n === 1 ? "حديث واحد" : n === 2 ? "حديثان" : (n <= 10 ? n + " أحاديث" : n + " حديثًا");
}
function buildFadail(key){
  const P = HPAGES[key || "fadail"];
  const index = document.getElementById(P.pre + "Index") || document.createElement("nav");
  const list = document.getElementById(P.pre + "List");
  const D = P.data();
  if (!index || !list || !D.length) return;
  const cats = P.order.map(id => D.find(c => c.id === id)).filter(Boolean)
    .concat(D.filter(c => !P.order.includes(c.id)));
  cats.forEach(cat => {
    // رابط سريع في أعلى الصفحة (الصفحات بلا أقسام لا تحتاجه)
    if (!P.flat) {
    const chip = document.createElement("button");
    chip.className = "fadail-chip";
    chip.dataset.cat = cat.id;
    chip.textContent = cat.title;
    chip.onclick = () => scrollToFadail(cat.id, false, key);
    index.appendChild(chip);
    }

    // عنوان القسم ثم أحاديثه
    const sec = document.createElement("section");
    sec.className = "fadail-section";
    sec.id = P.sec + cat.id;
    const h = document.createElement("h3");
    h.className = "fadail-sec";
    h.innerHTML = '<span class="fs-title"></span><small class="fs-count"></small>';
    h.querySelector(".fs-title").textContent = cat.title;
    h.querySelector(".fs-count").textContent = fadailCountLabel(cat.items.length);
    sec.dataset.total = cat.items.length;
    if (!P.flat) sec.appendChild(h);
    cat.items.forEach((it, n) => {
      const card = document.createElement("div");
      card.className = "hadith-card";
      card.dataset.rid = P.pre + ":" + cat.id + ":" + n;
      card.dataset.rlabel = cat.title + " — الحديث " + toArabicDigits(n + 1);
      if (it.head){
        const hd = document.createElement("div");
        hd.className = "hadith-head";
        hd.textContent = it.head;
        card.appendChild(hd);
      }
      const t = document.createElement("div");
      t.className = "hadith-text";
      t.textContent = it.text;
      const r = document.createElement("div");
      r.className = "hadith-source";
      r.textContent = it.ref;
      const src = fadailSrcType(it.ref);
      card.dataset.src = src;
      card.dataset.q = normAr(it.text + " " + it.ref);
      card.append(t);
      { const E = enTr(), tr0 = E && E.hadith[P.pre + ":" + cat.id + ":" + n];
        if (tr0) card.appendChild(enBlock(tr0[0], EN_SRC[tr0[2]], tr0[1] === 1)); }
      if (it.note){
        const nt = document.createElement("div");
        nt.className = "hadith-note";
        nt.textContent = it.note;
        card.appendChild(nt);
      }
      if (src === "both"){
        const bd = document.createElement("span");
        bd.className = "agreed-badge";
        bd.textContent = "متفق عليه";
        card.appendChild(bd);
      }
      card.appendChild(r);
      if (it.full) card.appendChild(fullHadithToggle(it));
      sec.appendChild(card);
    });
    list.appendChild(sec);
  });
}
/* «الحديث كاملًا» ⇄ «الحديث مختصرًا»: يبدّل بين المقطع والنص الكامل من المصدر نفسه */
function fullHadithToggle(it){
  const wrap = document.createElement("div");
  wrap.className = "hadith-full-wrap";
  const b = document.createElement("button");
  b.type = "button"; b.className = "full-btn"; b.textContent = "📜 الحديث كاملًا";
  b.setAttribute("aria-expanded", "false");
  let box = null;
  b.onclick = e => {
    e.stopPropagation();
    // الحديث الطويل جدًا (مثل حديث جابر في الحج): يُعرض في نافذة مستقلة لها تمرير خاص، فلا تطول الصفحة
    if (String(it.full).length > 1500 && !wrap.closest("#sheet")) {
      const d = document.createElement("div"); d.className = "hadith-full sheet-full"; d.dir = "rtl"; d.lang = "ar";
      const t = document.createElement("div"); t.className = "hf-text"; t.textContent = it.full;
      const s = document.createElement("div"); s.className = "hf-src"; s.textContent = it.fullSrc || "";
      d.append(t, s);
      openSheet(tr("📜 الحديث كاملًا"), d);
      return;
    }
    if (!box) {
      box = document.createElement("div");
      box.className = "hadith-full"; box.hidden = true;
      const t = document.createElement("div"); t.className = "hf-text"; t.textContent = it.full;
      const s = document.createElement("div"); s.className = "hf-src"; s.textContent = it.fullSrc || "";
      box.append(t, s); wrap.appendChild(box);
    }
    const open = box.hidden;
    box.hidden = !open;
    // عند عرض الكامل يُخفى المقطع ومصدره حتى لا يتكرر النص
    const card = wrap.parentElement;
    if (card) card.querySelectorAll(":scope > .hadith-text, :scope > .hadith-source, :scope > .agreed-badge, :scope > .hadith-note").forEach(el => { el.hidden = open; });
    b.textContent = open ? "📄 الحديث مختصرًا" : "📜 الحديث كاملًا";
    b.setAttribute("aria-expanded", String(open));
    if (!open && card) card.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  wrap.prepend(b);
  return wrap;
}
/* نوع المصدر: متفق عليه / البخاري / مسلم */
function fadailSrcType(ref){
  const b = /البخاري/.test(ref), m = /مسلم/.test(ref);
  return b && m ? "both" : b ? "b" : "m";
}
/* توحيد الحروف وحذف التشكيل للبحث */
function normAr(t){
  return String(t).replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/\s+/g, " ").toLowerCase();
}
const hFilterVal = { fadail: "all", qdhikr: "all", adab: "all", tarhib: "all" };
function setFadailFilter(f, key){
  key = key || "fadail";
  hFilterVal[key] = f;
  document.querySelectorAll("#" + key + "Filter .ff-btn").forEach(b => b.classList.toggle("active", b.dataset.f === f));
  filterFadail(key);
}
function filterFadail(key){
  key = key || "fadail";
  const P = HPAGES[key];
  const qEl = document.getElementById(P.pre + "Search");
  const q = normAr(qEl ? qEl.value.trim() : "");
  const words = q ? q.split(" ").filter(Boolean) : [];
  const f = hFilterVal[key];
  let shown = 0;
  document.querySelectorAll("#" + P.pre + "List .fadail-section").forEach(sec => {
    let n = 0;
    sec.querySelectorAll(".hadith-card").forEach(card => {
      const ok = (f === "all" || card.dataset.src === f) && words.every(w => card.dataset.q.includes(w));
      card.classList.toggle("hidden", !ok);
      if (ok) n++;
    });
    shown += n;
    sec.classList.toggle("hidden", n === 0);
    const cnt = sec.querySelector(".fs-count");
    if (cnt) cnt.textContent = fadailCountLabel(n);
    const chip = document.querySelector('#' + P.pre + 'Index .fadail-chip[data-cat="' + sec.id.slice(P.sec.length) + '"]');
    if (chip) chip.classList.toggle("hidden", n === 0);
  });
  const res = document.getElementById(P.pre + "Result");
  const active = words.length || f !== "all";
  if (res){
    res.classList.toggle("hidden", !active);
    res.textContent = shown ? "عدد النتائج: " + toArabicDigits(shown) : "لا توجد نتائج مطابقة";
  }
  document.getElementById(key)?.classList.toggle("fadail-filtering", !!active);
}

function scrollToFadail(id, instant, key){
  const P = HPAGES[key || "fadail"];
  const el = document.getElementById(P.sec + (FADAIL_ALIAS[id] || id));
  if (!el) return;
  const top = el.getBoundingClientRect().top + window.scrollY - 70;
  window.scrollTo({ top, behavior: instant ? "auto" : "smooth" });
}
buildFadail("fadail");
buildFadail("qdhikr");
buildFadail("adab");
buildFadail("tarhib");

/* ✅ زر نسخ/مشاركة لكل حديث */
document.querySelectorAll(".hadith-card").forEach(card => {
  const textEl = card.querySelector(".hadith-text");
  const srcEl = card.querySelector(".hadith-source");
  if (!textEl) return;
  const btn = document.createElement("button");
  btn.className = "mini-btn hadith-share";
  btn.textContent = "📋 نسخ / مشاركة";
  btn.addEventListener("click", () => {
    const text = textEl.textContent.replace(/\s+/g, " ").trim();
    const src = srcEl ? srcEl.textContent.trim() : "";
    const link = hadithLink(card);
    handleDuaCopy((src ? `${text}\n\n${src}` : text) + (link ? "\n\n" + link : ""), "حديث نبوي");
  });
  const tools = document.createElement("div");
  tools.className = "card-tools";
  tools.appendChild(btn);
  tools.appendChild(makeImgBtn(() => ({
    kind: "hadith", head: "حديث نبوي",
    text: textEl.textContent.replace(/\s+/g, " ").trim(),
    source: srcEl ? srcEl.textContent.trim() : ""
  })));
  const secEl = card.closest(".fadail-section");
  const pageName = { "fsec-": "العقيدة والعبادات", "asec-": "الأخلاق والآداب والمعاملات", "tsec-": "المنهيات" }[(secEl && secEl.id || "").slice(0, 5)] || "";
  const secTitle = secEl && secEl.querySelector(".fs-title") && secEl.id.slice(0, 5) !== "tsec-" ? secEl.querySelector(".fs-title").textContent : "";
  tools.appendChild(makeStar({
    text: textEl.textContent.replace(/\s+/g, " ").trim(),
    source: srcEl ? srcEl.textContent.trim() : "",
    type: ["حديث", pageName, secTitle].filter(Boolean).join(" · ")
  }));
  card.appendChild(tools);
});

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  // التحديث تلقائي بلا رسالة: تُنزَّل النسخة الجديدة في الخلفية، وتُطبَّق عندما يعود المستخدم
  // للتطبيق بعد غياب ٥ دقائق أو أكثر، ما لم يكن في تلاوة أو تسجيل أو كتابة (فتنتظر للمرة التالية)
  const hadSW = !!navigator.serviceWorker.controller;
  let swReloading = false, updateReady = false, hiddenAt = 0;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadSW || swReloading) return;
    updateReady = true;
  });
  const appBusy = () => {
    try {
      if (recite.active || (typeof recListAudio !== "undefined" && recListAudio && !recListAudio.paused) || recOn()) return true;
      if (qiblaState && qiblaState.on) return true;
      const sh = document.getElementById("sheet"); if (sh && !sh.classList.contains("hidden")) return true;
      const ae = document.activeElement;
      if (ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName) && ae.value) return true;
      if ([...document.querySelectorAll("textarea")].some(t => t.value && t.offsetParent)) return true;
    } catch (e) {}
    return false;
  };
  navigator.serviceWorker.register("sw.js").then(reg => {
    let lastCheck = Date.now();
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      const away = hiddenAt && Date.now() - hiddenAt >= 5 * 60000;
      if (updateReady && away && !appBusy()) { swReloading = true; location.reload(); return; }
      if (Date.now() - lastCheck < 30 * 60000) return;
      lastCheck = Date.now(); reg.update().catch(() => {});
    });
  }).catch(() => {});
  window.applyAppUpdate = () => { swReloading = true; location.reload(); };
}

/* =========================================================
   📖 المصحف الشريف (صور صفحات مصحف المدينة)
   ========================================================= */
const MUSHAF_CACHE = "quran-app-mushaf-v1";
let mushafPage = 1;
let mushafTab = "surah";
let mushafTouch = null;

function mushafSrc(p){ return "mushaf/" + String(p).padStart(3, "0") + ".webp"; }
function clampPage(p){ p = parseInt(p, 10); return isNaN(p) ? 1 : Math.min(MUSHAF_PAGES, Math.max(1, p)); }
function getMushafLast(){ return clampPage(localStorage.getItem("mushafLastPage") || 1); }
const MARK_COLORS = ["#16a34a", "#2563eb", "#d97706", "#db2777", "#7c3aed"];
const MARK_CTX = { read: "القراءة", hifz: "الحفظ", tad: "التدبّر" };
/* القسم الذي فُتح منه المصحف: لكل قسم علاماته الخاصة */
let mushafCtx = (() => { try { const c = sessionStorage.getItem("mushafCtx"); return MARK_CTX[c] ? c : "read"; } catch (e) { return "read"; } })();
let pendingCtx = null;
function setMushafCtx(c){ mushafCtx = MARK_CTX[c] ? c : "read"; try { sessionStorage.setItem("mushafCtx", mushafCtx); } catch (e) {} }
/* 🔖 علامات متعددة: [{p, name, t}] — الأحدث أولًا، مع ترحيل العلامة القديمة */
function getMushafMarks(){
  let list = lsJSON("mushafMarks", null, v => isArr(v) && v.every(x => isObj(x) && x.p));
  if (!list) {
    list = [];
    const old = localStorage.getItem("mushafBookmark");
    if (old) list.push({ p: clampPage(old), name: "", t: Date.now() });
    try { localStorage.setItem("mushafMarks", JSON.stringify(list)); } catch (e) {}
  }
  // علامات التدبّر انتقلت إلى علامات القراءة (مع ألوانها وملاحظاتها)؛ وإذا تكررت الصفحة تبقى علامة واحدة
  let mapped = list.map(x => ({ p: clampPage(x.p), name: String(x.name || ""), t: x.t || 0, c: MARK_COLORS.includes(x.c) ? x.c : MARK_COLORS[0], note: String(x.note || ""), ctx: MARK_CTX[x.ctx] && x.ctx !== "tad" ? x.ctx : "read" }));
  if (list.some(x => x.ctx === "tad")) {
    const seen = new Set();
    mapped = mapped.filter(x => { const k = x.ctx + ":" + x.p; if (seen.has(k)) return false; seen.add(k); return true; });
    try { localStorage.setItem("mushafMarks", JSON.stringify(mapped)); } catch (e) {}
  }
  return mapped;
}
/* سياق العلامات: التدبّر يستعمل علامات القراءة */
function markCtx(){ return mushafCtx === "tad" ? "read" : mushafCtx; }
function saveMushafMarks(list){
  try {
    localStorage.setItem("mushafMarks", JSON.stringify(list));
    if (list.length) localStorage.setItem("mushafBookmark", list[0].p); else localStorage.removeItem("mushafBookmark");
  } catch (e) {}
}
function marksOf(ctx){ return getMushafMarks().filter(x => x.ctx === ctx); }
function isMushafMarked(p){ return marksOf(markCtx()).some(x => x.p === p); }
function getMushafMark(){ const l = marksOf("read"); return l.length ? l[0].p : null; }

function surahOfPage(p){
  let s = quranSurahs[0];
  for (const x of quranSurahs) { if (x.p <= p) s = x; else break; }
  return s;
}
function surahsOnPage(p){
  // السور التي تبدأ في هذه الصفحة، وإلا فالسورة المستمرة فيها
  const list = quranSurahs.filter(x => x.p === p);
  return list.length ? list : [surahOfPage(p)];
}
function juzOfPage(p){
  let j = quranJuz[0];
  for (const x of quranJuz) { if (x.p <= p) j = x; else break; }
  return j;
}
function mushafPageLabel(p){
  return "صفحة " + p + " · سورة " + surahOfPage(p).n;
}

/* ---------- الصفحة الرئيسية للمصحف ---------- */
function renderMushafHome(){
  const last = localStorage.getItem("mushafLastPage");
  const t = document.getElementById("mushafContinueTitle");
  const i = document.getElementById("mushafContinueInfo");
  if (t && i) {
    t.textContent = "القراءة";
    i.textContent = last ? mushafPageLabel(getMushafLast()) : "من سورة الفاتحة";
  }
  const ri = document.getElementById("qtReadInfo");
  const EN = currentLang() === "en";
  if (ri) ri.textContent = last ? (EN ? "Continue · p. " + getMushafLast() : "تابع: صفحة " + toArabicDigits(getMushafLast())) : (EN ? "Al-Fatiha" : "الفاتحة");
  const mk = getMushafMark();
  const mi = document.getElementById("mushafMarkInfo");
  const mkN = marksOf("read").length;
  if (mi) mi.textContent = !mkN ? (EN ? "None" : "لا توجد") : mkN === 1 ? (EN ? "Page " + mk : "صفحة " + toArabicDigits(mk)) : (EN ? mkN + " bookmarks" : toArabicDigits(mkN) + " علامات");
  renderMushafList();
  renderKhatmaCard();
  renderTadabburCard();
  renderHifzCard();
  updateMushafOfflineInfo();
  updateQuranTiles();
  toggleQuranPanel(quranPanelOpen, true);
}

/* شريط أدوات القرآن: مربع واحد مفتوح في كل مرة، والضغط عليه مرة أخرى يغلقه */
var quranPanelOpen = null;
var Q_PANELS = { khatma: ["qpKhatma", "qtKhatma"], tad: ["qpTad", "qtTad"], hifz: ["qpHifz", "qtHifz"], };
function toggleQuranPanel(key, keep){
  if (!keep) quranPanelOpen = quranPanelOpen === key ? null : key;
  Object.entries(Q_PANELS).forEach(([k, [pid, tid]]) => {
    const on = k === quranPanelOpen;
    const p = document.getElementById(pid), t = document.getElementById(tid);
    if (p) p.hidden = !on;
    if (t) { t.classList.toggle("active", on); t.setAttribute("aria-selected", on ? "true" : "false"); }
  });
}
function updateQuranTiles(){
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  [["hifz", "ctxMarksHifz"]].forEach(([c, id]) => { const n = marksOf(c).length; set(id, n ? "(" + toArabicDigits(n) + ")" : ""); });
  { const n = tadNoteCount(); set("ctxBookTad", n ? "(" + toArabicDigits(n) + ")" : ""); }
  recPages().then(l => set("recCount", l.length ? "(" + toArabicDigits(l.length) + ")" : ""));
  const k = getKhatma();
  if (!k) set("qtKhatmaInfo", "ابدأ");
  else { const st = khatmaStatus(k); set("qtKhatmaInfo", st.done ? "تمّت ✓" : numL(Math.round(+st.pct)) + (currentLang() === "en" ? "%" : "٪")); }
  // التدبّر والحفظ: حالة اليوم أولًا (أُنجز / ينتظر)، ثم التقدّم
  const t = getTad();
  if (!t) set("qtTadInfo", "ابدأ");
  else if (t.last === todayKey()) set("qtTadInfo", "✓ اليوم");
  else { const pc = Math.floor((tadPageUnit(t.unit) ? (t.pos - 1) / MUSHAF_PAGES : t.pos / TOTAL_AYAT) * 100); set("qtTadInfo", pc > 0 ? "ورد اليوم · " + toArabicDigits(pc) + "٪" : "ورد اليوم"); }
  const h = getHifz();
  if (!h) set("qtHifzInfo", "ابدأ");
  else if (h.last === todayKey()) set("qtHifzInfo", "✓ اليوم");
  else set("qtHifzInfo", "ورد اليوم");
}

function setMushafTab(t){
  mushafTab = t;
  document.getElementById("mushafTabSearch")?.classList.toggle("active", t === "search");
  const qs = document.getElementById("quranSearch"), qi = document.getElementById("quranSearchInfo");
  if (qs) qs.style.display = t === "search" ? "" : "none";
  if (qi) qi.style.display = t === "search" ? "" : "none";
  if (t === "search") {
    const f0 = document.getElementById("mushafFilter"); if (f0) f0.style.display = "none";
    document.getElementById("mushafTabSurah")?.classList.remove("active");
    document.getElementById("mushafTabJuz")?.classList.remove("active");
    document.getElementById("mushafTabHizb")?.classList.remove("active");
    runQuranSearch(); setTimeout(() => qs?.focus(), 50);
    return;
  }
  document.getElementById("mushafTabSurah")?.classList.toggle("active", t === "surah");
  document.getElementById("mushafTabJuz")?.classList.toggle("active", t === "juz");
  document.getElementById("mushafTabHizb")?.classList.toggle("active", t === "hizb");
  const f = document.getElementById("mushafFilter");
  if (f) f.style.display = t === "surah" ? "" : "none";
  renderMushafList();
}

function renderMushafList(){
  const box = document.getElementById("mushafList");
  if (!box) return;
  if (mushafTab === "search") return;
  const q = typeof normalizeAr === "function"
    ? normalizeAr(document.getElementById("mushafFilter")?.value || "")
    : (document.getElementById("mushafFilter")?.value || "").trim();
  const cur = localStorage.getItem("mushafLastPage") ? getMushafLast() : 0;
  if (mushafTab === "hizb") { renderHizbList(box, cur); return; }
  const items = mushafTab === "surah"
    ? quranSurahs.map((x, i) => ({ no: i + 1, name: "سورة " + x.n, p: x.p, key: x.n }))
    : quranJuz.map((x, i) => ({ no: i + 1, name: x.n, p: x.p, key: x.n }));
  const filtered = (mushafTab === "surah" && q)
    ? items.filter(x => (typeof normalizeAr === "function" ? normalizeAr(x.key) : x.key).includes(q) || String(x.no) === q)
    : items;
  box.innerHTML = "";
  if (!filtered.length) {
    box.innerHTML = '<p class="mushaf-empty">لا توجد سورة بهذا الاسم</p>';
    return;
  }
  const frag = document.createDocumentFragment();
  filtered.forEach(x => {
    const b = document.createElement("button");
    b.className = "mushaf-item";
    const nextP = mushafTab === "juz" ? (quranJuz[x.no] ? quranJuz[x.no].p : MUSHAF_PAGES + 1) : null;
    if (cur && mushafTab === "juz" && cur >= x.p && cur < nextP) b.classList.add("current");
    b.innerHTML = '<span class="mi-no"></span><span class="mi-name"></span><span class="mi-page"></span>';
    b.querySelector(".mi-no").textContent = numL(x.no);
    b.querySelector(".mi-name").textContent = x.name;
    b.querySelector(".mi-page").textContent = "ص " + numL(x.p);
    b.onclick = () => openMushaf(x.p);
    frag.appendChild(b);
  });
  box.appendChild(frag);
}

/* 📑 الأحزاب وأرباعها: كل حزب سطر، وتحته أرباعه (الربع، النصف، ثلاثة الأرباع) */
function renderHizbList(box, cur){
  box.innerHTML = "";
  if (typeof quranHizbQ === "undefined") return;
  const frag = document.createDocumentFragment();
  const qName = ["", "ربع", "نصف", "ثلاثة أرباع"];
  const go = (s, a, p) => { if (recite.index) openMushafAtAyah(s, a); else openMushaf(p); };
  for (let h = 0; h < 60; h++) {
    const q = quranHizbQ.slice(h * 4, h * 4 + 4), nextP = h < 59 ? quranHizbQ[(h + 1) * 4][2] : MUSHAF_PAGES + 1;
    const wrap = document.createElement("div"); wrap.className = "hizb-row";
    const b = document.createElement("button"); b.className = "mushaf-item";
    if (cur && cur >= q[0][2] && cur < nextP) b.classList.add("current");
    b.innerHTML = '<span class="mi-no"></span><span class="mi-name"></span><span class="mi-page"></span>';
    b.querySelector(".mi-no").textContent = numL(h + 1);
    b.querySelector(".mi-name").textContent = "الحزب " + toArabicDigits(h + 1) + " · " + quranSurahs[q[0][0] - 1].n + " " + toArabicDigits(q[0][1]);
    b.querySelector(".mi-page").textContent = "ص " + numL(q[0][2]);
    b.onclick = () => go(q[0][0], q[0][1], q[0][2]);
    wrap.appendChild(b);
    const chips = document.createElement("div"); chips.className = "hizb-q";
    for (let k = 1; k < 4; k++) {
      const [s1, a1, p1] = q[k];
      const c = document.createElement("button"); c.type = "button";
      c.innerHTML = "<b></b><small></small>";
      c.querySelector("b").textContent = qName[k];
      c.querySelector("small").textContent = quranSurahs[s1 - 1].n + " " + toArabicDigits(a1) + " · ص " + toArabicDigits(p1);
      c.onclick = () => go(s1, a1, p1);
      chips.appendChild(c);
    }
    wrap.appendChild(chips);
    frag.appendChild(wrap);
  }
  box.appendChild(frag);
  // لتعمل الإشارة إلى بداية الربع في الصفحة
  try { if (!recite.index) loadAyatData().then(() => buildAyatIndex()).catch(() => {}); } catch (e) {}
}

function goMushafPageInput(){
  const v = document.getElementById("mushafGoPage")?.value;
  if (!v) return;
  openMushaf(clampPage(v));
}
function openMushafBookmark(){
  openMarksSheet("read");
}
function markTitle(m){ return m.name || "علامة · صفحة " + toArabicDigits(m.p); }
/* 🔖 قائمة العلامات: لون واسم وملاحظة لكل علامة */
function openMarksSheet(ctx){
  const readerOpen = !document.getElementById("mushafReader")?.classList.contains("hidden");
  if (!MARK_CTX[ctx] || ctx === "tad") ctx = readerOpen ? markCtx() : "read";
  const list = marksOf(ctx);
  const wrap = document.createElement("div");
  wrap.className = "marks-list";
  if (!list.length) {
    const p0 = document.createElement("p"); p0.className = "tf-range";
    p0.textContent = "لا توجد علامات في قسم " + MARK_CTX[ctx] + " بعد. افتح المصحف من هذا القسم، واضغط زر العلامة لإضافة علامة على الصفحة.";
    wrap.appendChild(p0);
  }
  list.forEach(m => {
    const row = document.createElement("div");
    row.className = "bm-row";
    const dot = document.createElement("span"); dot.className = "bm-dot"; dot.style.background = m.c;
    const info = document.createElement("button"); info.type = "button"; info.className = "bm-info";
    info.setAttribute("aria-label", "تعديل العلامة");
    info.innerHTML = "<b></b><small></small>";
    info.querySelector("b").textContent = markTitle(m);
    info.querySelector("small").textContent = "سورة " + surahOfPage(m.p).n + " · صفحة " + toArabicDigits(m.p);
    if (m.note) { const n = document.createElement("span"); n.className = "bm-note"; n.textContent = m.note; info.appendChild(n); }
    info.onclick = () => openMarkForm(m.p);
    const go = document.createElement("button"); go.type = "button"; go.className = "bm-go"; go.textContent = "انتقال ◀";
    go.onclick = () => { closeSheet(); if (readerOpen) showMushafPage(m.p); else openMushaf(m.p, ctx); };
    row.append(dot, info, go);
    wrap.appendChild(row);
  });
  if (readerOpen && ctx === markCtx()) {
    const add = document.createElement("button"); add.type = "button"; add.className = "bm-add";
    const has = list.some(x => x.p === mushafPage);
    add.textContent = has ? "✏️ تعديل علامة هذه الصفحة" : "＋ علامة على هذه الصفحة";
    add.onclick = () => openMarkForm(mushafPage);
    wrap.appendChild(add);
  }
  openSheet("🔖 علامات " + MARK_CTX[ctx], wrap);
}
/* إضافة علامة أو تعديلها: اللون، والاسم (كتابة حرة، والأسماء الجاهزة اختيارية)، وملاحظة */
function openMarkForm(p){
  const ctx = markCtx(), list = marksOf(ctx), cur = list.find(x => x.p === p);
  let color = cur ? cur.c : MARK_COLORS[list.length % MARK_COLORS.length];
  const wrap = document.createElement("div"); wrap.className = "bm-form";
  wrap.innerHTML = `<label>اللون</label><div class="bm-cols"></div>
    <label for="bmName">اسم العلامة (اختياري)</label><input id="bmName" type="text" maxlength="40" placeholder="اكتب اسمًا للعلامة">
    <label for="bmNote">ملاحظة (اختيارية)</label><input id="bmNote" type="text" maxlength="80" placeholder="اكتب ملاحظة">
    <div class="sheet-actions"><button type="button" class="primary bm-save">حفظ العلامة</button>${cur ? '<button type="button" class="bm-del">🗑️ حذف العلامة</button>' : ""}</div>`;
  const cols = wrap.querySelector(".bm-cols");
  MARK_COLORS.forEach(c => {
    const b = document.createElement("button"); b.type = "button"; b.style.background = c;
    b.setAttribute("aria-label", "لون العلامة");
    b.classList.toggle("on", c === color);
    b.onclick = () => { color = c; cols.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); };
    cols.appendChild(b);
  });
  const name = wrap.querySelector("#bmName"), note = wrap.querySelector("#bmNote");
  name.value = cur ? cur.name : ""; note.value = cur ? cur.note : "";
  wrap.querySelector(".bm-save").onclick = () => {
    let l = getMushafMarks().filter(x => !(x.p === p && x.ctx === ctx));
    l.unshift({ p, name: name.value.trim(), note: note.value.trim(), c: color, ctx, t: cur ? cur.t : Date.now() });
    if (l.length > 90) l = l.slice(0, 90);
    saveMushafMarks(l);
    showToast(cur ? tr("حُفظت العلامة") : (currentLang() === "en" ? "🔖 Bookmark added on page " + p : "🔖 وُضعت علامة على صفحة " + toArabicDigits(p)));
    document.getElementById("mrMarkBtn")?.classList.toggle("on", isMushafMarked(mushafPage));
    try { renderMushafHome(); } catch (e) {}
    openMarksSheet();
  };
  const del = wrap.querySelector(".bm-del");
  if (del) del.onclick = () => {
    saveMushafMarks(getMushafMarks().filter(x => !(x.p === p && x.ctx === ctx)));
    showToast("أُزيلت العلامة");
    document.getElementById("mrMarkBtn")?.classList.toggle("on", isMushafMarked(mushafPage));
    try { renderMushafHome(); } catch (e) {}
    openMarksSheet();
  };
  openSheet((cur ? "✏️ تعديل علامة " : "＋ علامة جديدة في ") + MARK_CTX[ctx] + " · صفحة " + toArabicDigits(p), wrap);
}
function alertSoft(msg){
  if (typeof showToast === "function") showToast(msg);
}

/* ---------- القارئ ---------- */
function openMushaf(p, ctx){
  const r = document.getElementById("mushafReader"), readerOpen = r && !r.classList.contains("hidden");
  // أزرار قسم الحفظ أو التدبّر تفتح المصحف بعلامات ذلك القسم، وغيرها بعلامات القراءة
  ctx = ctx || pendingCtx; pendingCtx = null;
  if (ctx) setMushafCtx(ctx);
  else if (!readerOpen) setMushafCtx("read");
  location.hash = "mushaf-" + clampPage(p);
}

function showMushafReader(p){
  const r = document.getElementById("mushafReader");
  if (!r) return;
  if (!tafsirState.open) document.getElementById("sheet")?.classList.add("hidden");   // يغلق نافذة الورد عند فتح المصحف
  // يفتح المصحف على آخر حجم اختاره القارئ (عادي أو مكبّر)
  if (r.classList.contains("hidden")) {
    let z = false; try { z = localStorage.getItem("mushafZoom") === "1"; } catch (e) {}
    r.classList.toggle("zoomed", z);
    document.getElementById("mrZoomBtn")?.classList.toggle("on", z);
  }
  r.classList.remove("hidden");
  document.body.classList.add("mushaf-open");
  showMushafPage(p);
}

function closeMushaf(){
  if (recite.active) stopRecite();
  try { toggleHifz(false); } catch (e) {}
  try { cancelAyahPick(); } catch (e) {}
  document.getElementById("tadBar")?.remove();
  const r = document.getElementById("mushafReader");
  if (r) r.classList.add("hidden");
  document.body.classList.remove("mushaf-open");
  if (String(location.hash).startsWith("#mushaf-")) location.hash = "quran";
}

function showMushafPage(p, fromRecite){
  p = clampPage(p);
  if (!fromRecite && recite.active && p !== mushafPage) stopRecite();
  clearHighlight();
  mushafPage = p;
  localStorage.setItem("mushafLastPage", p);
  logActivity("p", p);
  khatmaOnPage(p);
  try { updateSurahFadl(p); } catch (e) {}
  try { updateTadBar(p); } catch (e) {}
  const img = document.getElementById("mrImg");
  const loading = document.getElementById("mrLoading");
  const afterLoad = () => {
    fitMushafPage();
    try { updateMrJuz(p); } catch (e) {}
    if (hifz.on) try { refreshRecBtn(); } catch (e) {}
    if (recite.active && recite.phase === "ayah") highlightAyah(recite.s, recite.a);
    else if (flashAyah && flashAyah[2] === p) {
      const [fs, fa] = flashAyah; flashAyah = null;
      highlightAyah(fs, fa);
      setTimeout(() => { if (!recite.active && !tafsirState.open) clearHighlight(); }, 3500);
    } else markLastListen(p);
  };
  const txtMode = mushafMode() === "text";
  applyMushafModeUI();
  if (txtMode) {
    if (loading) { loading.textContent = "جارٍ تحميل الصفحة…"; loading.classList.remove("hidden"); }
    loadTxtPage(p).then(() => {
      if (mushafPage !== p || mushafMode() !== "text") return;
      renderTxtPage(p);
      loading?.classList.add("hidden");
      afterLoad();
    }).catch(() => {
      if (mushafPage !== p || !loading) return;
      loading.textContent = "تعذّر تحميل الصفحة. تأكد من الاتصال بالإنترنت.";
      loading.classList.remove("hidden");
    });
  } else if (img) {
    loading?.classList.remove("hidden");
    img.classList.add("loading");
    img.onload = () => {
      loading?.classList.add("hidden"); img.classList.remove("loading");
      afterLoad();
    };
    img.onerror = () => {
      if (loading) {
        loading.textContent = "تعذّر تحميل الصفحة. تأكد من الاتصال بالإنترنت.";
        loading.classList.remove("hidden");
      }
    };
    if (loading) loading.textContent = "جارٍ تحميل الصفحة…";
    img.src = mushafSrc(p);
    img.alt = "المصحف – " + mushafPageLabel(p);
  }
  const stage = document.getElementById("mrStage");
  if (stage) stage.scrollTop = 0;

  const names = surahsOnPage(p).map(s => s.n).join(" · ");
  const sEl = document.getElementById("mrSurah");
  if (sEl) sEl.textContent = (window.innerWidth < 430 && currentLang() !== "en") ? names : "سورة " + names; // الشاشة الضيقة: اسم السورة فقط حتى لا يُقص
  updateMrJuz(p);
  const range = document.getElementById("mrRange");
  if (range) range.value = p;
  const no = document.getElementById("mrPageNo");
  if (no) no.textContent = "صفحة " + numL(p) + " من " + numL(MUSHAF_PAGES);
  document.getElementById("mrMarkBtn")?.classList.toggle("on", isMushafMarked(p));

  // تحديث الرابط بدون إضافة خطوة جديدة في سجل الرجوع
  const h = "#mushaf-" + p;
  if (location.hash !== h) history.replaceState(null, "", h);

  // تجهيز الصفحتين المجاورتين مسبقًا
  [p + 1, p - 1, p + 2].forEach(n => {
    if (n < 1 || n > MUSHAF_PAGES) return;
    if (txtMode) loadTxtFont("qpcp" + n, "p" + n + ".woff2").catch(() => {});
    else { const im = new Image(); im.src = mushafSrc(n); }
  });
}


function updateMrJuz(p){
  const jEl = document.getElementById("mrJuz"); if (!jEl) return;
  const j = juzOfPage(p);
  const jn = quranJuz.indexOf(j) + 1;
  if (typeof currentLang === "function" && currentLang() === "en") { jEl.textContent = "Juz " + jn + " · " + hizbLabel(p, true); return; }
  const jt = window.innerWidth < 430 ? "الجزء " + toArabicDigits(jn) : j.n;
  jEl.textContent = jt + " · " + hizbLabel(p);
}
/* 📑 ربع الحزب في أعلى الصفحة (بحسب أول آية في الصفحة) */
function pageFirstAyah(p){
  try {
    if (txtLayout) { for (const ln of txtLayout[p - 1]) if (typeof ln[0] === "number") return [ln[2][0][0], ln[2][0][1]]; }
    if (typeof MUSHAF_AYAT !== "undefined" && MUSHAF_AYAT[p]) { const it = MUSHAF_AYAT[p][2][0]; return [it[0], it[1]]; }
  } catch (e) {}
  return null;
}
function hizbLabel(p, en){
  if (typeof quranHizbQ === "undefined") return "";
  const f = pageFirstAyah(p), key = f ? f[0] * 1000 + f[1] : null;
  let r = 0;
  for (let i = 0; i < quranHizbQ.length; i++) {
    const [s, a, qp] = quranHizbQ[i];
    if (key !== null ? s * 1000 + a <= key : qp <= p) r = i; else break;
  }
  const h = Math.floor(r / 4) + 1, q = r % 4;
  if (en) return ["Hizb ", "¼ Hizb ", "½ Hizb ", "¾ Hizb "][q] + h;
  return ["الحزب ", "ربع الحزب ", "نصف الحزب ", "ثلاثة أرباع الحزب "][q] + toArabicDigits(h);
}

/* 🧠 وضع الحفظ (المصحف المكتوب): تُخفى الكلمات، وتظهر الكلمة بالضغط عليها أو الآية كاملة بزر «الآية التالية» */
const hifz = { on: false };
function toggleHifz(force){
  hifz.on = typeof force === "boolean" ? force : !hifz.on;
  if (hifz.on && mushafMode() !== "text") hifz.on = false;
  const box = document.getElementById("mrTxt");
  box?.classList.toggle("hifz", hifz.on);
  box?.querySelectorAll(".w.shown").forEach(w => w.classList.remove("shown"));
  document.getElementById("mrHifzBtn")?.classList.toggle("on", hifz.on);
  let h = document.getElementById("hifzBar");
  const reader = document.getElementById("mushafReader");
  reader?.classList.toggle("hifz-on", hifz.on);
  if (!hifz.on) { if (recOn()) rec.mr.stop(); h?.remove(); try { fitMushafPage(); } catch (e) {} return; }
  try { cancelAyahPick(); } catch (e) {}
  if (!h) {
    // لوحة وضع الحفظ: داخل تخطيط القارئ (فوق الشريط السفلي) فلا تغطي أسطر الصفحة
    h = document.createElement("div");
    h.id = "hifzBar"; h.className = "hifz-panel";
    h.innerHTML = `<div class="hz-head"><b>${tr("وضع الحفظ")}</b><span>${tr("اضغط الكلمة لإظهارها")}</span>
        <button type="button" class="hz-x" onclick="toggleHifz(false)" aria-label="${tr("إنهاء وضع الحفظ")}">✕</button></div>
      <div class="hz-row">
        <button type="button" class="hz-btn hz-rec" id="hifzRecBtn" onclick="hifzRecToggle()"><span class="hz-ic">🎙</span><small class="hz-l"></small></button>
        <button type="button" class="hz-btn" onclick="hifzRevealNext()"><span class="hz-ic">👁️</span><small>${tr("إظهار آية")}</small></button>
        <button type="button" class="hz-btn" onclick="hifzHideAll()"><span class="hz-ic">🙈</span><small>${tr("إخفاء الكل")}</small></button>
        <button type="button" class="hz-btn" id="hifzMyRec" onclick="openRecSheet(mushafPage)" hidden><span class="hz-ic">🎧</span><small>${tr("تسميعي")}</small></button>
      </div>`;
    const bottom = reader?.querySelector(".mr-bottom");
    if (bottom) reader.insertBefore(h, bottom); else reader?.appendChild(h);
  }
  updateRecUI(); refreshRecBtn();
  try { fitMushafPage(); } catch (e) {}
}
/* 🎙️ تسجيل التسميع في وضع الحفظ: يبقى على الجهاز فقط (آخر تسجيل لكل صفحة) */
const REC_CACHE = "quran-rec-v1";
const rec = { mr: null, chunks: [], stream: null, t0: 0, timer: null, page: 0 };
/* كل تسجيل يُحفظ بمعرّف «الصفحة-الوقت» (والتسجيلات القديمة بمعرّف الصفحة وحدها) */
function recKey(id){ return new URL("rec/p" + id, location.href).href; }
function recPageOf(id){ return parseInt(String(id), 10) || 0; }
async function recIds(){
  try { return (await (await caches.open(REC_CACHE)).keys()).map(r => (/rec\/p(\d+(?:-\d+)?)$/.exec(r.url) || [])[1]).filter(Boolean); } catch (e) { return []; }
}
async function recLatestId(p){
  const meta = recMeta();
  const ids = (await recIds()).filter(id => recPageOf(id) === p);
  ids.sort((x, y) => ((meta[y] || {}).t || 0) - ((meta[x] || {}).t || 0));
  return ids[0] || "";
}
async function recSave(p, blob, t0){
  const id = p + "-" + Date.now();
  try { const c = await caches.open(REC_CACHE); await c.put(recKey(id), new Response(blob, { headers: { "Content-Type": blob.type } })); } catch (e) { return ""; }
  const meta = recMeta(); meta[id] = { t: Date.now(), d: Math.round((Date.now() - t0) / 1000), p }; saveRecMeta(meta);
  try { updateQuranTiles(); } catch (e) {}
  return id;
}
function recOn(){ return !!(rec.mr && rec.mr.state === "recording"); }
async function hifzRecToggle(){
  if (recOn()) { rec.mr.stop(); return; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") { showToast(tr("التسجيل غير مدعوم في هذا المتصفح.")); return; }
  let asked = false; try { asked = localStorage.getItem("micInfo") === "1"; } catch (e) {}
  if (!asked) {
    // قبل أول تسجيل: شرح سؤال المتصفح عن الميكروفون
    const w = document.createElement("div");
    w.innerHTML = `<p class="tf-range">${tr("سيطلب المتصفح إذن الميكروفون مرة واحدة، والتسجيل يبقى على جهازك.")}</p>
      <div class="sheet-actions"><button type="button" class="primary">${tr("ابدأ التسجيل")}</button></div>`;
    w.querySelector("button").onclick = () => { try { localStorage.setItem("micInfo", "1"); } catch (e) {} closeSheet(); hifzRecToggle(); };
    openSheet(tr("🎙 التسجيل"), w);
    return;
  }
  try { rec.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { showToast(tr("لم يُسمح باستخدام الميكروفون. اسمح به من إعدادات المتصفح ثم أعد المحاولة.")); return; }
  if (recite.active) stopRecite();
  rec.chunks = []; rec.page = mushafPage;
  let mr;
  try { mr = new MediaRecorder(rec.stream); } catch (e) { rec.stream.getTracks().forEach(t => t.stop()); showToast(tr("التسجيل غير مدعوم في هذا المتصفح.")); return; }
  rec.mr = mr;
  mr.ondataavailable = e => { if (e.data && e.data.size) rec.chunks.push(e.data); };
  mr.onstop = async () => {
    clearInterval(rec.timer);
    try { rec.stream.getTracks().forEach(t => t.stop()); } catch (e) {}
    updateRecUI();
    const blob = new Blob(rec.chunks, { type: mr.mimeType || "audio/webm" });
    if (blob.size < 500) return;
    await recSave(rec.page, blob, rec.t0);
    try { updateQuranTiles(); } catch (e) {}
    refreshRecBtn();
    if (hifz.on) openRecSheet(rec.page, blob);
  };
  mr.start(); rec.t0 = Date.now();
  rec.timer = setInterval(updateRecUI, 500); updateRecUI();
}
function updateRecUI(){
  const b = document.getElementById("hifzRecBtn"); if (!b) return;
  const on = recOn(), sec = on ? Math.floor((Date.now() - rec.t0) / 1000) : 0;
  b.classList.toggle("rec-on", on);
  document.getElementById("mushafReader")?.classList.toggle("recording", on);
  const l = b.querySelector(".hz-l");
  if (l) l.textContent = on ? tr("إيقاف") + " \u2066" + toArabicDigits(Math.floor(sec / 60)) + ":" + toArabicDigits(String(sec % 60).padStart(2, "0")) + "\u2069" : tr("تسجيل");
  b.setAttribute("aria-label", on ? tr("إيقاف التسجيل") : tr("تسجيل التسميع"));
}
async function refreshRecBtn(){
  const b = document.getElementById("hifzMyRec"); if (!b) return;
  let has = false;
  try { has = !!(await recLatestId(mushafPage)); } catch (e) {}
  b.hidden = !has;
}
async function openRecSheet(p, blob){
  if (!blob) { try { const id = await recLatestId(p); const r = id && await (await caches.open(REC_CACHE)).match(recKey(id)); if (r) blob = await r.blob(); } catch (e) {} }
  if (!blob) { showToast(tr("لا يوجد تسجيل لهذه الصفحة.")); return; }
  const url = URL.createObjectURL(blob);
  const wrap = document.createElement("div"); wrap.className = "rec-sheet";
  wrap.innerHTML = `<p class="tf-range">${tr("استمع، ثم أظهر الآيات للمراجعة.")}</p>
    <audio controls preload="auto"></audio>
    <div class="opt-grid one ayah-menu">
      <button class="opt" data-a="show">👁️ ${tr("إظهار الآيات")}</button>
      <button class="opt" data-a="husary">🎧 ${tr("تلاوة الحصري")}</button>
      <button class="opt" data-a="again">🎙 ${tr("تسجيل جديد")}</button>
      <button class="opt" data-a="del">🗑️ ${tr("حذف")}</button>
    </div>`;
  wrap.querySelector("audio").src = url;
  wrap.querySelector('[data-a="show"]').onclick = () => { closeSheet(); if (mushafPage === p) document.querySelectorAll("#mrTxt .w").forEach(w => w.classList.add("shown")); };
  wrap.querySelector('[data-a="husary"]').onclick = async () => {
    unlockReciteAudio(); closeSheet();
    try { await loadAyatData(); } catch (e) { return; }
    buildAyatIndex();
    const f = pageFirstAyah(p); if (!f) return;
    recite.active = true; playAyah(f[0], f[1], true);
    reciteTimer.mode = "page"; document.getElementById("raTimer")?.classList.add("on");
  };
  wrap.querySelector('[data-a="again"]').onclick = () => { closeSheet(); hifzHideAll(); hifzRecToggle(); };
  wrap.querySelector('[data-a="del"]').onclick = async () => {
    await deleteRec(p);
    closeSheet(); refreshRecBtn(); showToast(tr("حُذف التسجيل"));
  };
  openSheet(tr("🎙 تسميعك") + " · " + tr("صفحة") + " " + toArabicDigits(p), wrap);
}
/* 🎙 «تسجيلاتي»: كل تسجيلات التسميع المحفوظة على الجهاز */
function recMeta(){ const m = lsJSON("recMeta", {}, isObj); return m || {}; }
function saveRecMeta(m){ try { localStorage.setItem("recMeta", JSON.stringify(m)); } catch (e) {} }
async function recPages(){ return recIds(); }
async function deleteRec(id){
  if (typeof id === "number") id = await recLatestId(id);   // من نافذة التسجيل القديمة: آخر تسجيل للصفحة
  if (!id) return;
  try { await (await caches.open(REC_CACHE)).delete(recKey(id)); } catch (e) {}
  const m = recMeta(); delete m[id]; saveRecMeta(m);
  try { updateQuranTiles(); } catch (e) {}
}
let recListAudio = null;
const RP_SVG = d => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const RP_PLAY = RP_SVG('<polygon points="7 4 19 12 7 20 7 4"/>'), RP_PAUSE = RP_SVG('<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>');
async function openRecList(){
  const ids = await recIds(), meta = recMeta();
  ids.sort((a, b) => ((meta[b] || {}).t || 0) - ((meta[a] || {}).t || 0));
  const pages = ids;
  const wrap = document.createElement("div"); wrap.className = "rec-list";
  if (!pages.length) {
    wrap.innerHTML = `<p class="tf-range">${tr("لا توجد تسجيلات. سجّل من وضع الحفظ في المصحف.")}</p>`;
  }
  pages.forEach(id => {
    const m = meta[id] || {}, p = recPageOf(id);
    const row = document.createElement("div"); row.className = "bm-row rec-row";
    const play = document.createElement("button"); play.type = "button"; play.className = "rec-play"; play.innerHTML = RP_PLAY; play.setAttribute("aria-label", tr("تشغيل التسجيل"));
    const info = document.createElement("div"); info.className = "bm-info";
    info.innerHTML = "<b></b><small></small>";
    info.querySelector("b").textContent = "سورة " + surahOfPage(p).n + " · صفحة " + toArabicDigits(p);
    const when = m.t ? new Date(m.t).toLocaleString(currentLang() === "en" ? "en-GB" : "ar-SA-u-ca-gregory-nu-arab", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }) : "";
    const dur = m.d ? "\u2066" + toArabicDigits(Math.floor(m.d / 60)) + ":" + toArabicDigits(String(m.d % 60).padStart(2, "0")) + "\u2069" : "";
    info.querySelector("small").textContent = [when, dur].filter(Boolean).join(" · ");
    const go = document.createElement("button"); go.type = "button"; go.className = "bm-go"; go.textContent = tr("فتح الصفحة");
    go.onclick = () => { closeSheet(); openMushaf(p, "hifz"); setTimeout(() => { try { toggleHifz(true); } catch (e) {} }, 700); };
    const del = document.createElement("button"); del.type = "button"; del.className = "rec-del"; del.innerHTML = RP_SVG('<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'); del.setAttribute("aria-label", tr("حذف التسجيل"));
    del.onclick = () => appConfirm(tr("هل تريد حذف هذا التسجيل؟"), tr("نعم، احذفه"), async () => { if (recListAudio) recListAudio.pause(); await deleteRec(id); showToast(tr("حُذف التسجيل")); openRecList(); });
    play.onclick = async () => {
      if (recListAudio && recListAudio._p === id && !recListAudio.paused) { recListAudio.pause(); play.innerHTML = RP_PLAY; return; }
      if (recListAudio) { recListAudio.pause(); wrap.querySelectorAll(".rec-play").forEach(b => b.innerHTML = RP_PLAY); }
      try {
        const r = await (await caches.open(REC_CACHE)).match(recKey(id)); if (!r) return;
        recListAudio = new Audio(URL.createObjectURL(await r.blob())); recListAudio._p = id;
        recListAudio.onended = () => { play.innerHTML = RP_PLAY; };
        await recListAudio.play(); play.innerHTML = RP_PAUSE;
      } catch (e) { showToast(tr("تعذّر تشغيل التسجيل")); }
    };
    row.append(play, info, go, del);
    wrap.appendChild(row);
  });
  openSheet(tr("🎙 تسجيلاتي"), wrap);
}
function hifzRevealNext(){
  const ay = [...document.querySelectorAll("#mrTxt .ay")].find(a => a.querySelector(".w:not(.m):not(.shown)"));
  if (!ay) { showToast(tr("ظهرت آيات الصفحة كلها")); return; }
  document.querySelectorAll(`#mrTxt .ay[data-s="${ay.dataset.s}"][data-a="${ay.dataset.a}"] .w`).forEach(w => w.classList.add("shown"));
}
function hifzHideAll(){ document.querySelectorAll("#mrTxt .w.shown").forEach(w => w.classList.remove("shown")); }
function hifzTap(x, y){
  const el = document.elementFromPoint(x, y);
  const w = el && el.closest ? el.closest("#mrTxt .w") : null;
  if (w && !w.classList.contains("m")) { w.classList.toggle("shown"); return true; }
  return false;
}

/* 👉 تقليب الصفحة بالسحب (المصحف المكتوب): السحب لليمين للصفحة التالية، ولليسار للسابقة */
(function setupTxtSwipe(){
  const stage = document.getElementById("mrStage");
  if (!stage) return;
  let x0 = 0, y0 = 0, t0 = 0, multi = false;
  stage.addEventListener("touchstart", e => { multi = e.touches.length > 1; const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); }, { passive: true });
  stage.addEventListener("touchend", e => {
    if (multi || mushafMode() !== "text") return;
    if (document.getElementById("mushafReader")?.classList.contains("zoomed")) return;
    const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
    if (Date.now() - t0 > 700 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    swipeAt = Date.now();
    mushafStep(dx > 0 ? 1 : -1);
  }, { passive: true });
})();
let swipeAt = 0;

/* ⬇️ تحميل تلاوة سورة كاملة للاستماع دون إنترنت */
const AUDIO_CACHE = "quran-audio-v1";
const offlineAudio = new Map();
function audioDlSet(){ return new Set(lsJSON("audioDl", [], isArr) || []); }
function saveAudioDl(set){ try { localStorage.setItem("audioDl", JSON.stringify([...set].sort((a, b) => a - b))); } catch (e) {} }
function audioKey(url){ const m = /(\d{3})(\d{3})\.mp3$/.exec(url || ""); return m ? ayahUrl(+m[1], +m[2]) : null; }
async function offlineAudioUrl(url){
  const k = audioKey(url); if (!k) return null;
  if (offlineAudio.has(k)) return offlineAudio.get(k);
  if (!("caches" in window)) return null;
  try {
    const r = await (await caches.open(AUDIO_CACHE)).match(k);
    if (!r) return null;
    const u = URL.createObjectURL(await r.blob());
    offlineAudio.set(k, u); return u;
  } catch (e) { return null; }
}
let audioDownloading = 0;
function audioPartSet(){ return new Set(lsJSON("audioDlPart", [], isArr) || []); }
function saveAudioPart(set){ try { localStorage.setItem("audioDlPart", JSON.stringify([...set])); } catch (e) {} }
async function downloadSurahAudio(s){
  if (audioDownloading || !("caches" in window)) return;
  try { await loadAyatData(); buildAyatIndex(); } catch (e) { showToast(tr("تعذّر التحميل. تأكد من الاتصال بالإنترنت.")); return; }
  audioDownloading = s;
  requestPersistentStorage();
  const n = recite.counts[s], c = await caches.open(AUDIO_CACHE);
  let g0 = 0; for (let i = 1; i < s; i++) g0 += recite.counts[i] || 0;
  const list = []; for (let a = 1; a <= n; a++) list.push([s, a, g0 + a]);
  if (s !== 1 && s !== 9) list.push([1, 1, 1]);   // البسملة قبل السورة
  const name = quranSurahs[s - 1].n;
  openSheet("⬇️ " + "تحميل تلاوة سورة " + name, `<p id="adTxt">${tr("جارٍ التحميل… لا تغلق التطبيق حتى يكتمل.")}</p><div class="mushaf-progress"><span id="adBar"></span></div><p id="adCount" class="tf-range"></p><div class="sheet-actions" id="adAct"></div>`);
  let saved = 0;
  const tick = () => {
    const b = document.getElementById("adBar"); if (b) b.style.width = Math.round(saved / list.length * 100) + "%";
    const t = document.getElementById("adCount"); if (t) t.textContent = toArabicDigits(saved) + " / " + toArabicDigits(list.length) + " " + tr("آية");
  };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const why = { block: 0, busy: 0, slow: 0, http: 0 };   // أسباب التعذّر، لرسالة دقيقة في النهاية
  async function grab(u){
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    let timedOut = false;
    const to = setTimeout(() => { timedOut = true; ctl && ctl.abort(); }, 25000);
    try {
      const r = await fetch(u, { mode: "cors", signal: ctl ? ctl.signal : undefined });
      if (!r.ok) { if (r.status === 429 || r.status === 503) why.busy++; else why.http++; return null; }
      const b = await r.blob();
      return b.size >= 1000 ? b : null;
    } catch (e) { if (timedOut) why.slow++; else why.block++; return null; } finally { clearTimeout(to); }
  }
  async function one([ss, aa, g]){
    const key = ayahUrl(ss, aa);
    if (await c.match(key)) return true;
    // للحفظ: المصدر الذي يسمح بحفظ ملفاته من المتصفح أولًا، ثم البقية
    const srcs = ["https://cdn.islamic.network/quran/audio/128/ar.husary/" + g + ".mp3", altAyahUrl(key, 1), key];
    for (let round = 0; round < 2; round++) {   // محاولتان لكل مصدر، مع مهلة قصيرة بينهما
      for (const u of srcs) {
        const b = await grab(u);
        if (b) { try { await c.put(key, new Response(b, { headers: { "Content-Type": "audio/mpeg" } })); return true; } catch (e) { return false; } }
      }
      await wait(1200);
    }
    return false;
  }
  let next = 0; const missing = [];
  async function worker(){ while (next < list.length) { const it = list[next++]; if (await one(it)) saved++; else missing.push(it); tick(); } }
  tick();
  await Promise.all([worker(), worker()]);
  audioDownloading = 0;
  const t = document.getElementById("adTxt"), act = document.getElementById("adAct");
  const full = audioDlSet(), part = audioPartSet();
  if (!missing.length) {
    full.add(s); part.delete(s); saveAudioDl(full); saveAudioPart(part);
    if (t) t.textContent = tr("✅ حُفظت تلاوة السورة، وتعمل الآن دون إنترنت.");
  } else {
    if (saved) { part.add(s); saveAudioPart(part); }   // ما حُفظ يعمل دون إنترنت، والباقي من الإنترنت
    const reason = why.busy ? "خادم التلاوة طلب التمهّل؛ انتظر دقيقة ثم أكمل التحميل." : why.slow ? "الاتصال بطيء؛ أكمل التحميل لاحقًا." : why.block ? "خوادم التلاوة لم تسمح بحفظ بعض الملفات في هذا المتصفح." : "تعذّر الوصول إلى خوادم التلاوة.";
    if (t) t.textContent = tr("حُفظت") + " " + toArabicDigits(saved) + " " + tr("من") + " " + toArabicDigits(list.length) + ". " + tr(reason);
    if (act) { const b = document.createElement("button"); b.type = "button"; b.className = "primary"; b.textContent = tr("إكمال التحميل"); b.onclick = () => downloadSurahAudio(s); act.appendChild(b); }
  }
  try { renderAudioDlInfo(); } catch (e) {}
}
async function deleteSurahAudio(s){
  try {
    const c = await caches.open(AUDIO_CACHE);
    const n = (recite.counts && recite.counts[s]) || SURAH_AYAT[s - 1];
    for (let a = 1; a <= n; a++) { const k = ayahUrl(s, a); await c.delete(k); if (offlineAudio.has(k)) { URL.revokeObjectURL(offlineAudio.get(k)); offlineAudio.delete(k); } }
  } catch (e) {}
  const set = audioDlSet(); set.delete(s); saveAudioDl(set);
  const part = audioPartSet(); part.delete(s); saveAudioPart(part);
  openAudioDlSheet();
  try { renderAudioDlInfo(); } catch (e) {}
}
function openAudioDlSheet(){
  const set = [...audioDlSet()];
  openSheet("🎧 التلاوات المحفوظة", set.length
    ? `<p class="tf-range">${tr("تعمل هذه السور دون إنترنت. لتحميل سورة: اضغط على أي آية فيها في المصحف، ثم «تحميل تلاوة السورة».")}</p><div class="opt-grid one">` + set.map(n => `<div class="ad-row"><b>سورة ${quranSurahs[n - 1].n}</b><button type="button" onclick="deleteSurahAudio(${n})">🗑️ ${tr("حذف")}</button></div>`).join("") + "</div>"
    : `<p class="tf-range">${tr("لا توجد تلاوات محفوظة. لتحميل سورة: اضغط على أي آية فيها في المصحف، ثم «تحميل تلاوة السورة».")}</p>`);
}
function renderAudioDlInfo(){
  const el = document.getElementById("audioDlInfo"); if (!el) return;
  const n = audioDlSet().size;
  el.textContent = n ? "محفوظ على جهازك تلاوة " + toArabicDigits(n) + " سورة." : "لا توجد تلاوات محفوظة بعد.";
}

/* =========================================================
   👆 الضغط على آية: الاستماع منها، تحديد آيات للاستماع والتكرار، التفسير، النسخ
   ========================================================= */
const ayahSel = { s: 0, from: 0, picking: false, menu: false };
let tapTimer = null;
async function onAyahTap(x, y){
  try { await loadAyatData(); buildAyatIndex(); } catch (e) { if (mushafMode() !== "text") return false; }
  const hit = ayahAtPoint(x, y);
  if (!hit) return false;
  const [s, a] = hit;
  if (ayahSel.picking) {
    if (s !== ayahSel.s) { showToast(tr("اختر آية من السورة نفسها")); return true; }
    ayahSel.picking = false; showSelHint(false);
    const from = Math.min(ayahSel.from, a), to = Math.max(ayahSel.from, a);
    clearHighlight();
    for (let k = from; k <= to; k++) highlightAyah(s, k, true);
    ayahSel.menu = true;
    openRepeatSheet(s, from, to);
    return true;
  }
  if (recite.active) return false;
  highlightAyah(s, a);
  // في ورد التدبّر: الضغط على الآية يفتح تفسيرها مباشرة
  try { const t = mushafCtx === "tad" ? tadActive() : null; if (t && tadWirdAyat(t).indexOf(ayahGI(s, a)) >= 0) { openTafsir(s, a); return true; } } catch (e) {}
  openAyahMenu(s, a);
  return true;
}
function openAyahMenu(s, a){
  const name = quranSurahs[s - 1].n;
  openSheet("سورة " + name + " · الآية " + a, `<div class="opt-grid one ayah-menu">
    <button class="opt" onclick="ayahMenuPlayOne(${s},${a})">🎧 استمع لهذه الآية فقط</button>
    <button class="opt" onclick="ayahMenuPlay(${s},${a})">🎧 الاستماع من هذه الآية</button>
    <button class="opt" onclick="ayahMenuPick(${s},${a})">🔁 تحديد آيات للاستماع والتكرار</button>
    <button class="opt" onclick="ayahSel.menu=false;closeSheet();openTafsir(${s},${a})">📘 التفسير</button>
    ${mushafCtx === "hifz" ? `<button class="opt" onclick="openHifzNote(${s},${a})">📝 ملاحظة حفظ${hifzNoteGet(s, a) ? " ✓" : ""}</button>` : ""}
    <button class="opt" onclick="ayahMenuCopy(${s},${a})">📋 نسخ الآية</button>
    <button class="opt" onclick="ayahMenuShare(${s},${a})">📤 مشاركة نص</button>
    <button class="opt" onclick="ayahMenuImage(${s},${a})">🖼 مشاركة صورة</button>
    ${audioDlSet().has(s) ? `<button class="opt" onclick="openAudioDlSheet()">✅ تلاوة السورة محفوظة دون إنترنت</button>` : audioPartSet().has(s) ? `<button class="opt" onclick="downloadSurahAudio(${s})">⬇️ إكمال تحميل تلاوة سورة ${name}</button>` : `<button class="opt" onclick="downloadSurahAudio(${s})">⬇️ تحميل تلاوة سورة ${name} للاستماع دون إنترنت</button>`}
  </div>`);
  ayahSel.menu = true;
}
async function ayahMenuPlay(s, a){
  unlockReciteAudio();
  ayahSel.menu = false; closeSheet();
  if (!recite.active) {
    try { await loadAyatData(); } catch (e) { return; }
    buildAyatIndex(); recite.active = true;
  }
  playAyah(s, a, true);
}
function ayahMenuPick(s, a){
  ayahSel.menu = false; closeSheet();
  Object.assign(ayahSel, { s, from: a, picking: true });
  highlightAyah(s, a);
  showSelHint(true);
}
function showSelHint(on){
  let h = document.getElementById("selHint");
  if (!on) { h?.remove(); return; }
  if (!h) {
    h = document.createElement("div");
    h.id = "selHint"; h.className = "sel-hint"; h.setAttribute("role", "status");
    h.innerHTML = `<span>${tr("اضغط على آخر آية تريدها في المقطع")}</span><button type="button" onclick="cancelAyahPick()">${tr("إلغاء")}</button>`;
    document.getElementById("mushafReader")?.appendChild(h);
  }
}
function cancelAyahPick(){
  ayahSel.picking = false; showSelHint(false);
  if (!recite.active) clearHighlight();
}
async function ayahMenuCopy(s, a){
  try { if (!self.QURAN_TEXT) await loadScriptOnce("js/quran-text.js"); } catch (e) {}
  const row = self.QURAN_TEXT && self.QURAN_TEXT.find(x => x[0] === s && x[1] === a);
  if (!row) { showToast(tr("تعذّر نسخ الآية")); return; }
  const txt = "﴿" + row[2] + "﴾ [" + quranSurahs[s - 1].n + ": " + a + "]";
  try { await navigator.clipboard.writeText(txt); showToast(tr("نُسخت الآية")); }
  catch (e) { showToast(tr("تعذّر نسخ الآية")); }
  closeSheet();
}

/* =========================================================
   📝 المصحف المكتوب: خط مجمع الملك فهد (QPC V1، طبعة 1405) وترتيب أسطر QUL
   الصفحات وأسطرها مطابقة للمصحف المصوّر، فلا تتغير الختمة ولا العلامات ولا التلاوة
   ========================================================= */
const TXT_DIR = "mushaf-txt/";
const TXT_K = 100 / 1540;   // حجم الخط إلى عرض السطر (مقيس على كل الصفحات)
// المصحف المصوّر مخفي حتى تجهز صور أوضح: المصحف المكتوب هو المعتمد (الصور باقية في المستودع)
function mushafMode(){ return "text"; }
function mushafBg(){ try { return localStorage.getItem("mushafBg") || "auto"; } catch (e) { return "auto"; } }
let txtLayout = null, txtLayoutP = null;
function loadTxtLayout(){
  if (txtLayout) return Promise.resolve(txtLayout);
  if (!txtLayoutP) txtLayoutP = fetch(TXT_DIR + "layout-v2.json").then(r => { if (!r.ok) throw new Error("layout"); return r.json(); })
    .then(j => (txtLayout = j)).catch(e => { txtLayoutP = null; throw e; });
  return txtLayoutP;
}
const txtFontP = {};
function loadTxtFont(name, file){
  if (!txtFontP[name]) {
    if (typeof FontFace === "undefined") return Promise.reject(new Error("font"));
    const ff = new FontFace(name, "url(" + TXT_DIR + file + ")");
    txtFontP[name] = ff.load().then(f => { document.fonts.add(f); return f; }).catch(e => { delete txtFontP[name]; throw e; });
  }
  return txtFontP[name];
}
function loadTxtPage(p){
  return Promise.all([loadTxtLayout(), loadTxtFont("qpcp" + p, "p" + p + ".woff2"), loadTxtFont("qpcqc", "qc.woff2"), loadTxtFont("qpcsn", "sn.woff2")]);
}
function txtLineHtml(ln, sel){
  if (ln[0] === "S") return `<div class="tl tl-sn"><span class="tl-hd">header</span><span class="tl-nm">surah${pad3(ln[1])} surah-icon</span></div>`;
  if (ln[0] === "B") return `<div class="tl tl-b">\ufdfd</div>`;
  const ws = ln[1].split(" "); let k = 0, inner = [];
  for (const [s, a, n, e] of ln[2]) {
    const part = ws.slice(k, k + n).map((w, i) => `<span class="w${e && i === n - 1 ? " m" : ""}">${w}</span>`).join(" ");
    inner.push(`<span class="ay${sel && sel.has(s + ":" + a) ? " tsel" : ""}" data-s="${s}" data-a="${a}">${part}</span>`); k += n;
  }
  return `<div class="tl${ln[0] ? " tl-c" : ""}">${inner.join(" ")}</div>`;
}
function renderTxtPage(p){
  const box = document.getElementById("mrTxt");
  if (!box || !txtLayout) return;
  const h = txtLayout[p - 1].map(ln => txtLineHtml(ln)).join("");
  box.innerHTML = h;
  box.dataset.p = p;
  box.classList.toggle("hifz", hifz.on);
  box.style.fontFamily = "qpcp" + p;
  box.classList.toggle("tl-open", p <= 2);
  try { hifzNoteMarks(); } catch (e) {}
}
function fitTxtPage(){
  const page = document.getElementById("mrPage"), stage = document.getElementById("mrStage"), box = document.getElementById("mrTxt");
  if (!page || !stage || !box || !box.firstChild) return;
  const zoomed = document.getElementById("mushafReader")?.classList.contains("zoomed");
  const W = stage.clientWidth - 8, H = stage.clientHeight - 8, LH = 1.78, PX = 0.3, PY = 0.35;
  // عرض الصفحة كاملًا، فإن كانت الشاشة قصيرة يُصغَّر الخط حتى تظهر الأسطر الخمسة عشر كلها
  let fs = W / (1 / TXT_K + 2 * PX);
  fs = Math.min(fs, H / (15 * LH + 2 * PY), 46);
  if (zoomed) fs *= 1.5;
  fs = Math.max(10, fs);
  const pw = fs / TXT_K + 2 * fs * PX, ph = zoomed ? fs * (15 * LH + 2 * PY) : Math.max(fs * (15 * LH + 2 * PY), H);
  page.classList.remove("framed");
  page.style.position = ""; page.style.left = ""; page.style.top = ""; page.style.clipPath = "";
  page.style.setProperty("width", pw + "px", zoomed ? "important" : "");
  page.style.setProperty("height", ph + "px", zoomed ? "important" : "");
  const open = box.classList.contains("tl-open");
  box.style.fontSize = (open ? fs * 1.15 : fs) + "px";
  box.style.padding = (fs * PY) + "px " + (fs * PX) + "px";
  box.style.setProperty("--lh", (fs * LH) + "px");
  fitTxtLines(box, fs, pw - 2 * fs * PX, LH);
}
/* مقاس إطار اسم السورة، وتضييق السطر الأطول من المساحة (يُستخدم في الصفحة وفي مقتطفات الآيات) */
function fitTxtLines(box, fs, cw, LH){
  box.querySelectorAll(".tl-sn").forEach(sn => {
    const hf = cw / 8.047;
    sn.style.height = (fs * LH) + "px";
    const hd = sn.querySelector(".tl-hd"), nm = sn.querySelector(".tl-nm");
    hd.style.fontSize = hf + "px"; hd.style.top = ((fs * LH - hf) / 2) + "px";
    nm.style.fontSize = (hf * 0.62) + "px";
  });
  // سطر أطول من المساحة (نادر): تُضيَّق المسافات بين كلماته، فإن لم يكفِ يُصغَّر خط الصفحة قليلًا
  const lines = [...box.querySelectorAll(".tl:not(.tl-sn):not(.tl-b)")];
  const squeeze = () => {
    let worst = 1;
    lines.forEach(l => {
      l.style.wordSpacing = "";
      const over = l.scrollWidth - l.clientWidth;
      if (over > 1) {
        const n = Math.max(1, (l.textContent.match(/ /g) || []).length);
        l.style.wordSpacing = (-Math.min(over / n + 0.5, parseFloat(box.style.fontSize) * 0.25)) + "px";
        if (l.scrollWidth > l.clientWidth + 1) worst = Math.max(worst, l.scrollWidth / l.clientWidth);
      }
    });
    return worst;
  };
  const worst = squeeze();
  if (worst > 1) { box.style.fontSize = (parseFloat(box.style.fontSize) / worst * 0.99) + "px"; squeeze(); }
}
function highlightTxtAyah(s, a){
  const els = document.querySelectorAll(`#mrTxt .ay[data-s="${s}"][data-a="${a}"]`);
  els.forEach(e => e.classList.add("hl"));
  const r = document.getElementById("mushafReader"), stage = document.getElementById("mrStage");
  if (els.length && r && r.classList.contains("zoomed") && stage) {
    const sr = stage.getBoundingClientRect(), er = els[0].getBoundingClientRect();
    if (er.top < sr.top + 10 || er.bottom > sr.bottom - 10) stage.scrollTo({ top: Math.max(0, stage.scrollTop + er.top - sr.top - 40), behavior: "smooth" });
  }
}
function applyMushafModeUI(){
  const txt = mushafMode() === "text";
  const r = document.getElementById("mushafReader");
  document.getElementById("mrImg")?.classList.toggle("hidden", txt);
  document.getElementById("mrHl")?.classList.toggle("hidden", txt);
  document.getElementById("mrTxt")?.classList.toggle("hidden", !txt);
  if (r) {
    r.classList.toggle("txt-mode", txt);
    const bg = mushafBg();
    ["white", "sepia", "dark"].forEach(c => r.classList.toggle("tbg-" + c, txt && bg === c));
  }
  const ms = document.getElementById("mushafModeSel"); if (ms) ms.value = txt ? "text" : "img";
  const bs = document.getElementById("mushafBgSel"); if (bs) bs.value = mushafBg();

}
function setMushafMode(v){
  try { localStorage.setItem("mushafMode", v === "text" ? "text" : "img"); } catch (e) {}
  if (v !== "text") try { toggleHifz(false); } catch (e) {}
  applyMushafModeUI();
  try { updateMushafOfflineInfo(); } catch (e) {}
  const r = document.getElementById("mushafReader");
  if (r && !r.classList.contains("hidden")) showMushafPage(mushafPage, true);
}
const MUSHAF_BGS = ["auto", "white", "sepia", "dark"];
const MUSHAF_BG_NAMES = { auto: "تلقائي (حسب المظهر)", white: "أبيض", sepia: "بني فاتح", dark: "داكن" };
function cycleMushafBg(){
  const cur = mushafBg(), nx = MUSHAF_BGS[(MUSHAF_BGS.indexOf(cur) + 1) % MUSHAF_BGS.length];
  setMushafBg(nx);
  showToast(tr("المظهر") + ": " + tr(MUSHAF_BG_NAMES[nx]));
}
function setMushafBg(v){
  try { localStorage.setItem("mushafBg", v); } catch (e) {}
  applyMushafModeUI();
}
try { applyMushafModeUI(); } catch (e) {}

function mushafStep(d){
  const n = mushafPage + d;
  if (n < 1 || n > MUSHAF_PAGES) return;
  showMushafPage(n);
}
function mushafRangePreview(v){
  const no = document.getElementById("mrPageNo");
  if (no) no.textContent = mushafPageLabel(clampPage(v));
}

function toggleMushafBookmark(){
  // زر العلامة في المصحف: قائمة العلامات، وإن لم توجد علامات فإضافة علامة مباشرة
  if (!marksOf(markCtx()).length) openMarkForm(mushafPage); else openMarksSheet(markCtx());
}

/* 🧭 الانتقال السريع داخل المصحف: سورة أو جزء أو صفحة */
function openMushafJump(){
  const cur = mushafPage || getMushafLast();
  const wrap = document.createElement("div");
  wrap.className = "jump-box";
  const mk = (label, sel) => { const l = document.createElement("label"); l.className = "jump-row"; const sp = document.createElement("span"); sp.textContent = label; l.append(sp, sel); return l; };
  const sSel = document.createElement("select");
  quranSurahs.forEach((x, i) => { const o = document.createElement("option"); o.value = x.p; o.textContent = (currentLang() === "en" && typeof surahEnName === "function") ? (i + 1) + ". " + surahEnName(x.n) : toArabicDigits(i + 1) + ". " + x.n; if (surahOfPage(cur) === x) o.selected = true; sSel.appendChild(o); });
  sSel.onchange = () => { closeSheet(); openMushaf(sSel.value); };
  const jSel = document.createElement("select");
  quranJuz.forEach(x => { const o = document.createElement("option"); o.value = x.p; o.textContent = x.n; if (juzOfPage(cur) === x) o.selected = true; jSel.appendChild(o); });
  jSel.onchange = () => { closeSheet(); openMushaf(jSel.value); };
  const pr = document.createElement("div"); pr.className = "jump-page";
  const pIn = document.createElement("input"); pIn.type = "number"; pIn.min = 1; pIn.max = MUSHAF_PAGES; pIn.inputMode = "numeric"; pIn.placeholder = currentLang() === "en" ? "Page number (1 - " + MUSHAF_PAGES + ")" : "رقم الصفحة (1 - " + MUSHAF_PAGES + ")";
  const pGo = document.createElement("button"); pGo.className = "mini-btn primary"; pGo.textContent = "انتقال";
  const goPage = () => { if (pIn.value) { closeSheet(); openMushaf(pIn.value); } };
  pGo.onclick = goPage; pIn.onkeydown = e => { if (e.key === "Enter") goPage(); };
  pr.append(pIn, pGo);
  wrap.append(mk("السورة", sSel), mk("الجزء", jSel), pr);
  const nb = document.createElement("button"); nb.id = "nightReadBtn"; nb.className = "mini-btn";
  nb.onclick = () => toggleNightRead();
  wrap.appendChild(nb);
  setTimeout(applyNightRead, 0);
  if (marksOf(markCtx()).length) {
    const mb = document.createElement("button"); mb.className = "mini-btn"; mb.textContent = "🔖 علامات " + MARK_CTX[markCtx()] + " (" + marksOf(markCtx()).length + ")";
    mb.onclick = () => openMarksSheet(markCtx()); wrap.appendChild(mb);
  }
  openSheet("الانتقال والعرض", wrap);
}

function toggleMushafZoom(){
  const r = document.getElementById("mushafReader");
  if (!r) return;
  r.classList.toggle("zoomed");
  if (!r.classList.contains("zoomed")) r.classList.remove("bars-hidden");
  setTimeout(() => { fitMushafPage(); if (recite.active && recite.phase === "ayah") highlightAyah(recite.s, recite.a); }, 30);
  document.getElementById("mrZoomBtn")?.classList.toggle("on", r.classList.contains("zoomed"));
  try { localStorage.setItem("mushafZoom", r.classList.contains("zoomed") ? "1" : "0"); } catch (e) {}
}

(function setupMushafGestures(){
  const stage = document.getElementById("mrStage");
  if (!stage) return;
  // ✅ الصفحة ثابتة: لا تقليب باللمس أو السحب، والتنقل بالأزرار (السابقة/التالية) فقط
  let lastTap = { t: 0, x: 0, y: 0, bars: false };
  stage.addEventListener("click", e => {
    const r = document.getElementById("mushafReader");
    // 🔍 لمسة مزدوجة: تكبير/تصغير حول موضع اللمس
    const now = Date.now();
    if (now - lastTap.t < 350 && Math.abs(e.clientX - lastTap.x) < 40 && Math.abs(e.clientY - lastTap.y) < 40) {
      lastTap.t = 0; clearTimeout(tapTimer);
      const img = document.getElementById("mrPage");
      const rc = img ? img.getBoundingClientRect() : null;
      const fx = rc ? (e.clientX - rc.left) / rc.width : .5, fy = rc ? (e.clientY - rc.top) / rc.height : .5;
      toggleMushafZoom();
      r.classList.toggle("bars-hidden", lastTap.bars);
      if (r.classList.contains("zoomed")) setTimeout(() => {
        const im = document.getElementById("mrPage"); if (!im) return;
        stage.scrollLeft = Math.max(0, fx * im.offsetWidth - stage.clientWidth / 2);
        stage.scrollTop = Math.max(0, fy * im.offsetHeight - stage.clientHeight / 2);
      }, 80);
      return;
    }
    lastTap = { t: now, x: e.clientX, y: e.clientY, bars: r.classList.contains("bars-hidden") };
    if (recite.active && !ayahSel.picking) {
      const hit = ayahAtPoint(e.clientX, e.clientY);
      if (hit) { playAyah(hit[0], hit[1], true); return; }
    }
    if (hifz.on && mushafMode() === "text" && !r.classList.contains("zoomed")) { if (hifzTap(e.clientX, e.clientY)) return; }
    if (Date.now() - swipeAt < 400) return;
    // ضغطة واحدة على آية: قائمة الآية (ننتظر قليلًا حتى لا تتعارض مع اللمسة المزدوجة للتكبير)
    const x = e.clientX, y = e.clientY;
    clearTimeout(tapTimer);
    tapTimer = setTimeout(async () => {
      const used = await onAyahTap(x, y);
      if (!used && r.classList.contains("zoomed")) r.classList.toggle("bars-hidden");
    }, 300);
  });
  document.addEventListener("keydown", e => {
    const r = document.getElementById("mushafReader");
    if (!r || r.classList.contains("hidden")) return;
    if (e.key === "ArrowLeft") mushafStep(1);
    else if (e.key === "ArrowRight") mushafStep(-1);
    else if (e.key === "Escape") closeMushaf();
  });
})();

/* ---------- الحفظ للقراءة بدون إنترنت ---------- */
async function countCachedMushaf(){
  if (!("caches" in window)) return null;
  try {
    const c = await caches.open(MUSHAF_CACHE);
    const paths = (await c.keys()).map(k => new URL(k.url).pathname);
    return {
      pages: mushafMode() === "text" ? paths.filter(p => /\/mushaf-txt\/p\d+\.woff2$/.test(p)).length : paths.filter(p => /\/mushaf\/\d{3}\.webp$/.test(p)).length,
      tafsir: paths.filter(p => /\/tafsir\/\d{3}\.js$/.test(p)).length
    };
  } catch (e) { return null; }
}
async function updateMushafOfflineInfo(){
  const info = document.getElementById("mushafOfflineInfo");
  const btn = document.getElementById("mushafDlBtn");
  const n = await countCachedMushaf();
  if (n === null) { if (btn) btn.style.display = "none"; return; }
  if (btn) { btn.style.display = ""; btn.textContent = tr(mushafMode() === "text" ? "تحميل المصحف والتفسير (حوالي 56 ميجابايت)" : "تحميل المصحف والتفسير (حوالي 126 ميجابايت)"); }
  if (n.pages >= MUSHAF_PAGES && n.tafsir >= 114) {
    if (info) info.textContent = "✅ المصحف والتفسير محفوظان كاملين على جهازك ويعملان بدون إنترنت.";
    if (btn) btn.style.display = "none";
  } else if (info) {
    info.textContent = n.pages
      ? "محفوظ على جهازك " + n.pages + " صفحة من " + MUSHAF_PAGES + ". الصفحات التي تقرؤها تُحفظ تلقائيًا."
      : "الصفحات التي تقرؤها تُحفظ تلقائيًا لتفتح بدون إنترنت.";
  }
}
let mushafDownloading = false;
async function downloadMushaf(){
  if (mushafDownloading || !("caches" in window)) return;
  mushafDownloading = true;
  requestPersistentStorage();
  const btn = document.getElementById("mushafDlBtn");
  const prog = document.getElementById("mushafProgress");
  const bar = document.getElementById("mushafProgressBar");
  const info = document.getElementById("mushafOfflineInfo");
  const ptxt = document.getElementById("mushafProgressTxt");
  if (btn) btn.disabled = true;
  ptxt?.classList.remove("hidden");
  prog?.classList.remove("hidden");
  let c;
  try { c = await caches.open(MUSHAF_CACHE); }
  catch (e) {
    mushafDownloading = false;
    if (btn) btn.disabled = false;
    ptxt?.classList.add("hidden"); prog?.classList.add("hidden");
    showToast(tr("المتصفح يمنع حفظ الملفات لهذا الموقع. اسمح بحفظ بيانات الموقع من إعدادات المتصفح ثم أعد المحاولة."));
    return;
  }
  // الصفحات ثم ملفات التفسير ونص القرآن ومواضع الآيات
  const urls = [];
  const txtDl = mushafMode() === "text";
  if (txtDl) { urls.push(TXT_DIR + "layout-v2.json", TXT_DIR + "qc.woff2", TXT_DIR + "sn.woff2"); for (let p = 1; p <= MUSHAF_PAGES; p++) urls.push(TXT_DIR + "p" + p + ".woff2"); }
  else for (let p = 1; p <= MUSHAF_PAGES; p++) urls.push(mushafSrc(p));
  const MB = txtDl ? 56 : 126;
  for (let s = 1; s <= 114; s++) urls.push("tafsir/" + pad3(s) + ".js");
  urls.push("js/quran-text.js", "js/mushaf-ayat.js");
  const TOTAL = urls.length;
  let done = 0, failed = 0, next = 0;
  const tick = () => {
    const pct = Math.round(done / TOTAL * 100);
    if (bar) bar.style.width = pct + "%";
    const en = typeof currentLang === "function" && currentLang() === "en";
    const mb = Math.round(pct * MB / 100);
    if (info) info.textContent = en ? "Downloading… keep the app open until it finishes." : "جارٍ التحميل… لا تغلق التطبيق حتى يكتمل.";
    if (ptxt) ptxt.textContent = en ? pct + "% · " + mb + " of " + MB + " MB" : toArabicDigits(pct) + "٪ · " + toArabicDigits(mb) + " من " + toArabicDigits(MB) + " ميجابايت";
  };
  async function worker(){
    while (next < TOTAL) {
      const url = new URL(urls[next++], location.href).href;
      try {
        if (!(await c.match(url))) {
          const res = await fetch(url);
          if (res.ok) await c.put(url, res); else failed++;
        }
      } catch (e) { failed++; }
      done++; tick();
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);
  mushafDownloading = false;
  if (btn) btn.disabled = false;
  prog?.classList.add("hidden");
  ptxt?.classList.add("hidden");
  if (failed && info) info.textContent = "تعذّر حفظ " + failed + " صفحة. تأكد من الاتصال ثم اضغط الزر مرة أخرى.";
  else { try { localStorage.setItem("offlineFull", "1"); } catch (e) {} updateMushafOfflineInfo(); }
}

/* =========================================================
   🎧 تلاوة الشيخ محمود خليل الحصري (مرتّل) مع تلوين الآية
   الصوت آية آية من everyayah.com
   ========================================================= */
const RECITE_BASE = "https://everyayah.com/data/Husary_128kbps/";
const recite = { active:false, playing:false, s:0, a:0, phase:"", repeat:false, audio:null, next:null, index:null, counts:null };
let ayatLoading = null;

function loadAyatData(){
  if (typeof MUSHAF_AYAT !== "undefined") return Promise.resolve();
  if (ayatLoading) return ayatLoading;
  ayatLoading = new Promise((res, rej) => {
    const sc = document.createElement("script");
    sc.src = "js/mushaf-ayat.js";
    sc.onload = () => {
      // ميل الأسطر المقيس من الصور: ملف مستقل يتحدّث مع كل إصدار، وإن تعذّر يعمل التلوين بالطريقة السابقة
      const sl = document.createElement("script");
      sl.src = "js/mushaf-lines.js";
      sl.onload = sl.onerror = () => {
        try { if (self.MUSHAF_FIX) for (const p in self.MUSHAF_FIX) if (MUSHAF_AYAT[p]) MUSHAF_AYAT[p][2] = self.MUSHAF_FIX[p]; } catch (e) {}
        for (const k in _lineModels) delete _lineModels[k]; res();
      };
      document.head.appendChild(sl);
    };
    sc.onerror = () => { ayatLoading = null; rej(); };
    document.head.appendChild(sc);
  });
  return ayatLoading;
}
function buildAyatIndex(){
  if (recite.index) return;
  recite.index = {}; recite.counts = {};
  for (let p = 1; p <= MUSHAF_PAGES; p++) {
    for (const [s, a] of MUSHAF_AYAT[p][2]) {
      recite.index[s * 1000 + a] = p;
      recite.counts[s] = Math.max(recite.counts[s] || 0, a);
    }
  }
}
const pad3 = n => String(n).padStart(3, "0");
const ayahUrl = (s, a) => RECITE_BASE + pad3(s) + pad3(a) + ".mp3";

/* ---------- مقاس الصفحة وطبقة التلوين ---------- */
/* تباعد الأسطر في صورة كل صفحة (بالبكسل لعرض 1000) لتوحيد حجم الخط */
const MUSHAF_DY = [68,64,83,83,79,89,75,82,72,87,74,80,85,82,85,82,82,88,84,86,90,83,86,80,84,87,85,81,79,85,81,81,76,81,80,83,78,82,80,88,80,82,80,82,89,86,92,84,81,81,84,82,86,81,86,81,86,79,82,85,88,82,83,82,82,83,85,82,87,85,85,82,83,80,78,84,82,91,81,83,91,80,82,83,87,82,86,86,83,89,81,80,86,87,84,87,81,94,80,90,82,88,82,94,88,86,83,89,81,87,85,88,87,88,89,86,85,88,83,80,87,88,84,87,85,93,86,88,83,92,84,88,79,80,84,94,85,94,80,88,88,88,81,81,86,83,91,83,84,84,82,88,81,89,82,85,81,87,80,83,79,84,82,84,79,81,82,84,79,83,80,84,81,85,80,81,84,83,80,84,85,84,86,85,84,88,81,86,83,84,87,86,86,86,82,81,84,90,85,103,80,92,88,87,94,86,91,79,88,89,86,85,85,85,88,91,85,92,85,90,83,89,86,90,86,90,84,94,81,92,82,90,86,86,84,85,83,83,86,84,84,82,83,82,79,82,83,84,82,86,80,82,82,83,82,83,87,86,82,87,83,82,82,84,81,82,80,82,86,83,75,80,91,82,89,82,84,82,97,80,85,80,84,84,84,80,80,84,85,83,80,84,84,83,83,87,81,84,83,81,86,82,82,82,97,81,89,85,87,87,95,79,88,84,86,87,83,84,86,86,88,81,85,89,85,87,93,86,86,86,88,94,92,89,88,83,96,83,88,86,91,90,94,87,88,86,96,84,86,82,97,83,85,80,82,84,90,84,85,82,96,78,82,82,84,85,85,81,88,81,85,82,96,82,81,79,85,82,83,80,82,82,84,78,85,82,83,83,85,87,91,84,88,85,87,80,87,88,82,83,94,80,85,83,83,80,84,82,88,82,84,90,86,86,80,81,84,82,83,83,84,80,86,83,84,86,84,80,84,84,87,81,83,85,96,82,81,78,83,80,85,81,88,79,88,81,85,80,81,81,84,85,86,79,85,80,83,81,85,85,90,81,89,78,84,83,85,82,84,80,88,83,83,81,81,86,83,80,80,76,84,77,82,78,81,80,82,81,85,79,86,83,84,89,88,79,86,79,86,80,83,81,84,81,81,80,85,84,82,81,83,80,82,80,84,82,81,77,82,81,82,82,82,78,83,79,86,80,84,77,87,78,81,80,82,77,88,77,85,79,81,81,82,77,83,78,86,85,82,82,86,79,81,81,83,80,79,82,85,78,86,78,82,79,87,80,83,79,85,78,85,79,81,80,85,84,83,80,78,82,80,79,79,74,76,79,80,76,80,80,81,81,80,78,78,82,85,82,86,84,82,87,85,82];
const MUSHAF_FRAME = [0,46,978,1451,26,61,995,1398,73,122,920,1436,103,113,968,1435,65,90,872,1345,99,102,948,1520,38,102,846,1300,155,109,947,1432,58,108,848,1282,120,122,953,1441,71,111,859,1295,121,112,942,1396,53,104,938,1467,149,107,962,1425,54,130,908,1472,104,122,943,1429,74,123,894,1440,49,123,931,1510,56,94,885,1449,63,113,933,1483,88,125,937,1555,111,110,939,1426,78,127,936,1501,138,111,951,1388,78,105,899,1455,70,124,947,1510,44,105,860,1458,136,116,948,1411,78,107,877,1374,77,113,945,1471,75,112,886,1394,140,120,943,1427,82,116,870,1333,138,106,936,1402,84,98,872,1371,111,99,948,1427,74,120,858,1360,107,128,943,1443,67,97,871,1362,83,110,954,1535,71,97,867,1361,117,116,951,1447,63,120,855,1379,142,122,948,1461,46,132,915,1554,120,118,974,1504,39,104,943,1568,146,127,954,1430,43,107,879,1423,143,109,949,1403,58,119,885,1472,141,102,949,1412,59,128,929,1513,139,110,942,1413,59,126,879,1508,136,101,937,1399,82,129,922,1499,147,99,957,1373,71,131,859,1427,103,111,938,1478,76,110,944,1525,145,100,947,1419,88,124,901,1444,143,98,952,1423,68,97,880,1430,145,95,946,1424,76,93,896,1465,140,91,962,1406,61,92,869,1407,122,109,940,1471,75,107,875,1462,144,102,949,1411,71,101,893,1437,136,101,961,1384,70,106,868,1352,91,107,933,1528,57,100,875,1419,72,105,974,1550,40,111,881,1471,117,91,953,1420,68,126,939,1589,114,97,959,1390,52,103,883,1417,147,98,954,1442,64,104,904,1503,114,105,946,1432,51,100,884,1471,131,103,955,1470,38,136,847,1472,84,118,943,1537,54,102,848,1387,152,100,958,1394,52,90,888,1449,120,112,947,1513,63,107,875,1450,123,101,943,1505,53,98,892,1387,34,115,950,1631,65,105,894,1395,129,103,955,1558,56,126,873,1454,131,109,960,1525,63,102,880,1416,131,104,966,1523,62,106,860,1422,133,98,964,1521,76,120,861,1448,144,124,961,1580,33,109,861,1438,151,85,970,1478,49,113,909,1478,106,120,947,1536,59,102,924,1490,122,119,941,1493,63,102,923,1505,99,136,933,1582,74,120,880,1480,115,116,952,1534,74,95,870,1437,126,85,914,1356,58,84,880,1489,135,109,946,1531,63,100,872,1448,139,95,956,1514,62,116,897,1509,115,110,936,1593,57,118,889,1508,92,100,946,1510,46,129,846,1464,96,131,971,1603,65,106,905,1456,122,114,940,1538,64,115,857,1396,148,136,949,1505,67,102,916,1445,89,104,954,1606,38,115,900,1467,81,116,951,1564,54,118,860,1423,134,97,953,1510,51,127,928,1541,111,103,972,1499,49,115,933,1495,133,98,947,1399,70,135,861,1503,138,117,957,1427,77,99,941,1553,111,103,947,1436,85,128,883,1460,128,110,947,1462,64,118,861,1441,153,112,979,1514,77,124,857,1413,155,101,973,1524,64,117,848,1440,155,92,956,1456,63,115,862,1411,152,97,967,1495,59,103,862,1375,143,102,953,1446,58,115,857,1377,132,106,948,1454,61,99,867,1417,143,101,961,1457,50,97,856,1355,144,106,951,1412,60,113,855,1458,144,101,956,1452,59,116,861,1411,148,105,942,1434,56,113,857,1389,112,140,924,1491,65,111,875,1413,140,124,950,1487,56,129,857,1413,160,101,948,1395,54,125,899,1482,145,105,948,1447,77,128,858,1431,139,112,938,1440,70,121,902,1501,147,104,948,1435,70,125,869,1504,143,105,940,1477,77,131,879,1482,104,105,941,1500,57,107,859,1415,142,103,948,1487,54,114,862,1438,105,102,949,1452,58,113,865,1502,129,104,945,1476,63,124,881,1496,134,113,977,1491,60,129,864,1442,144,105,948,1410,59,103,858,1400,89,104,952,1550,57,124,890,1480,42,97,947,1670,73,107,881,1383,75,106,946,1584,67,122,924,1540,122,114,964,1543,46,132,970,1664,161,106,962,1485,43,129,923,1577,151,102,948,1373,58,131,884,1542,126,134,923,1539,56,141,853,1522,145,104,954,1470,68,133,859,1484,146,117,945,1478,75,130,881,1531,96,126,933,1577,71,135,858,1501,86,109,946,1581,61,122,851,1481,95,92,948,1544,59,110,858,1437,144,89,962,1523,62,102,904,1496,126,134,944,1570,82,134,857,1516,142,109,942,1544,64,118,877,1468,156,100,944,1530,60,112,856,1436,98,110,932,1584,61,109,874,1426,76,121,942,1556,59,136,856,1519,77,124,939,1507,60,115,869,1464,145,103,952,1462,48,113,859,1447,154,117,962,1478,46,105,852,1491,140,115,938,1456,55,106,852,1466,143,105,939,1417,61,122,888,1461,155,110,957,1431,60,106,878,1380,117,125,936,1455,52,121,852,1459,150,114,940,1453,64,104,872,1424,112,112,943,1502,50,125,845,1437,151,100,944,1413,52,108,853,1428,138,96,948,1439,65,112,862,1418,144,112,939,1461,62,120,890,1494,136,109,950,1478,65,116,861,1435,153,101,957,1489,61,117,856,1456,119,117,929,1444,79,123,877,1436,145,103,951,1446,69,118,873,1424,145,114,944,1428,62,112,860,1404,102,107,931,1422,49,123,888,1511,155,101,965,1425,43,113,852,1422,160,102,970,1381,51,133,917,1595,147,108,954,1424,54,139,883,1561,156,107,949,1420,52,117,849,1470,145,114,945,1435,58,150,961,1698,119,119,930,1394,62,136,867,1494,127,120,939,1406,55,124,877,1470,134,118,939,1463,51,97,904,1456,138,96,939,1375,64,114,859,1408,136,107,942,1452,39,112,847,1470,121,101,946,1429,39,108,852,1393,145,100,947,1448,55,117,852,1471,116,109,932,1448,56,106,866,1434,86,93,929,1496,72,110,871,1428,130,94,932,1442,84,112,879,1443,131,94,940,1391,44,123,918,1504,152,101,977,1409,36,111,911,1442,147,114,969,1431,47,154,939,1719,141,116,967,1419,41,143,954,1577,115,123,961,1478,62,148,864,1549,81,135,967,1530,37,175,932,1711,139,146,944,1410,48,131,850,1549,115,108,945,1449,36,122,845,1497,107,113,944,1502,42,115,861,1448,129,95,937,1452,70,115,861,1486,128,100,933,1476,76,141,872,1558,127,116,941,1426,62,132,864,1507,113,138,934,1555,64,125,861,1504,141,123,949,1508,65,160,893,1646,131,126,947,1511,76,141,861,1508,142,96,946,1479,54,116,871,1531,120,117,937,1598,54,132,911,1613,154,103,971,1545,49,115,844,1523,141,98,969,1434,50,105,938,1648,138,122,951,1449,42,143,847,1555,148,114,975,1481,36,126,878,1590,151,111,968,1536,45,124,900,1627,152,103,976,1501,38,107,857,1509,147,92,961,1476,37,146,898,1671,137,115,954,1475,44,120,857,1498,123,97,937,1420,56,146,948,1695,143,83,949,1416,46,123,871,1497,143,108,945,1407,55,96,887,1424,128,109,943,1474,46,141,852,1571,128,124,945,1471,41,137,861,1498,140,104,945,1417,46,159,925,1702,146,87,956,1353,56,119,856,1428,138,93,950,1408,46,125,862,1482,118,124,968,1463,25,136,851,1515,145,99,942,1393,33,134,847,1542,138,119,936,1421,33,139,849,1499,121,111,939,1436,53,96,946,1639,143,107,939,1421,43,107,864,1405,134,116,947,1387,36,115,845,1476,151,107,952,1409,44,120,846,1453,141,117,941,1405,46,109,860,1424,146,101,948,1436,47,136,858,1486,139,108,941,1370,54,124,860,1494,137,112,938,1432,58,109,875,1424,107,104,938,1442,37,128,858,1495,91,112,928,1513,64,99,915,1554,137,122,946,1473,45,144,862,1543,139,96,938,1476,61,125,877,1515,139,111,944,1412,56,134,905,1524,89,112,967,1538,36,115,833,1444,120,113,946,1444,45,148,904,1658,143,115,952,1403,39,139,858,1515,131,108,942,1444,45,131,840,1471,119,135,931,1426,57,136,854,1484,123,128,926,1446,72,119,934,1525,110,100,935,1413,61,97,879,1443,37,132,932,1600,52,110,866,1500,150,98,950,1478,58,114,857,1400,146,126,947,1438,56,108,912,1454,149,114,950,1419,56,112,868,1443,144,97,943,1441,45,149,851,1491,132,113,931,1398,53,140,861,1534,132,112,929,1442,66,115,875,1458,128,105,936,1484,59,111,877,1467,138,120,931,1414,46,117,869,1466,140,115,958,1470,40,130,855,1524,131,114,952,1424,34,117,851,1463,76,110,930,1484,42,119,961,1659,136,101,935,1427,52,104,861,1414,134,118,936,1384,27,118,862,1456,144,101,940,1388,46,134,875,1507,139,111,937,1418,43,129,883,1543,136,114,938,1395,40,115,914,1529,144,102,945,1394,58,102,860,1477,138,112,942,1408,47,94,859,1396,120,113,941,1429,54,132,855,1491,100,101,944,1465,45,137,871,1531,144,111,943,1392,48,99,876,1481,145,106,954,1404,51,124,853,1476,143,105,943,1419,43,117,850,1464,84,109,947,1489,38,133,921,1587,146,97,961,1415,30,143,885,1590,142,95,945,1356,32,120,841,1483,131,117,947,1458,24,124,842,1494,134,119,945,1449,41,132,857,1495,142,126,949,1419,37,114,895,1551,117,114,941,1459,55,137,854,1472,142,104,946,1422,33,106,849,1419,87,121,942,1518,34,125,854,1465,142,105,948,1410,50,102,872,1397,133,99,941,1345,58,110,877,1477,146,102,942,1352,59,124,866,1454,145,104,946,1376,45,132,876,1444,134,109,940,1406,65,123,873,1446,139,116,953,1429,62,126,864,1413,139,96,948,1380,56,120,877,1507,130,120,944,1477,42,113,862,1473,100,114,959,1549,30,135,887,1551,136,97,939,1381,24,106,857,1508,148,110,961,1384,50,135,864,1525,133,125,948,1420,42,95,874,1448,140,107,943,1392,49,95,868,1458,114,109,938,1429,41,116,853,1443,145,97,943,1402,41,93,862,1469,149,95,963,1457,30,110,858,1435,130,106,946,1428,49,111,856,1447,137,108,947,1424,53,94,862,1420,147,91,965,1384,48,109,856,1438,148,106,935,1440,45,104,857,1422,129,100,949,1362,50,109,865,1440,139,110,962,1414,56,119,865,1449,135,91,945,1408,62,110,910,1419,142,101,968,1378,31,116,858,1451,145,107,973,1388,35,136,855,1528,144,105,934,1396,57,120,850,1481,147,118,944,1380,47,110,871,1507,147,124,943,1400,46,106,851,1418,138,122,952,1400,39,112,858,1427,145,115,949,1366,37,121,855,1533,151,126,949,1399,38,133,849,1513,153,100,963,1388,36,108,854,1414,141,102,951,1420,54,102,866,1420,137,105,935,1365,59,117,871,1430,133,119,935,1394,31,111,862,1492,94,131,939,1525,41,114,853,1434,128,112,933,1450,57,124,882,1475,146,109,939,1391,57,121,853,1415,141,88,932,1362,51,120,874,1455,118,116,934,1419,61,107,895,1406,124,111,949,1428,46,114,861,1488,152,107,941,1378,56,140,844,1525,139,112,936,1384,42,103,856,1429,131,104,927,1393,57,100,896,1496,137,106,930,1396,40,89,861,1417,116,116,922,1404,39,115,864,1490,136,105,931,1373,23,120,859,1500,141,110,936,1413,50,112,858,1423,148,109,941,1416,44,116,855,1442,85,119,948,1500,43,117,843,1449,156,111,952,1415,48,107,846,1379,132,110,943,1427,52,109,852,1408,129,124,940,1428,66,112,878,1381,133,113,931,1326,72,102,877,1347,128,118,933,1420,64,121,862,1416,146,120,940,1369,57,117,866,1426,140,107,962,1433,52,130,877,1435,136,128,955,1428,54,120,859,1433,158,100,959,1374,59,104,859,1365,153,117,951,1437,57,106,854,1492,126,108,936,1435,60,121,853,1501,122,111,930,1458,66,115,865,1457,51,111,933,1528,55,132,875,1494,131,112,938,1433]; // الإطار الخارجي لكل صفحة (x0,y0,x1,y1 بوحدة عرض الصورة = 1000) — للعرض فقط، الصور لا تتغير
function fitMushafPage(){
  if (mushafMode() === "text") { fitTxtPage(); return; }
  const page = document.getElementById("mrPage");
  const stage = document.getElementById("mrStage");
  const img = document.getElementById("mrImg");
  if (!page || !stage || !img || !img.naturalWidth) return;
  const ratio = img.naturalHeight / img.naturalWidth;
  const W = stage.clientWidth, H = stage.clientHeight;
  let fit = Math.max(50, Math.min(W, H / ratio));
  // توحيد حجم الخط بين الصفحات: صور المسح تختلف في نسبة الخط إلى عرض الصفحة،
  // فنصغّر الصفحات ذات الخط الأكبر قليلًا حتى يبدو الخط بالحجم نفسه في كل الصفحات
  try {
    const dy = MUSHAF_DY[mushafPage - 1];
    if (dy && mushafPage > 2) { const dyRef = 80; if (dy > dyRef) fit = fit * dyRef / dy; }
  } catch (e) {}
  const zoomed = document.getElementById("mushafReader")?.classList.contains("zoomed");
  // توحيد مقاس الإطار ومكانه في كل الصفحات: الصورة تُكبَّر أو تُصغَّر وتُزاح حتى يظهر إطارها بالمقاس نفسه وفي المكان نفسه
  // (الصورة نفسها لا تُقص ولا تُعدَّل؛ ما حول الإطار من اسم السورة والجزء وعلامة الحزب يبقى ظاهرًا)
  const f = MUSHAF_FRAME.slice((mushafPage - 1) * 4, mushafPage * 4);
  if (!zoomed && f.length === 4 && f[2] > f[0]) {
    const fw = (f[2] - f[0]) / 1000;           // عرض الإطار من عرض الصورة
    const ASP = 1.64, HDR = 0.1, SIDE = 0.14, BOT = 0.04; // صندوق الإطار الموحّد (النسبة المعتادة)، وسطر السورة فوقه، وهامش علامة الحزب، وما تحته
    const pad = 6, AW = W - pad * 2, AH = H - pad * 2;
    const Fw = Math.max(80, Math.min(AW / (1 + SIDE * 2), AH / (ASP + HDR + BOT)));
    // الإطار الممدود طوليًا في المسح يُصغَّر حتى لا يتجاوز طول الصندوق، فلا تظهر صفحة أكبر من غيرها
    const asp = (f[3] - f[1]) / (f[2] - f[0]);
    const Fp = asp > ASP ? Fw * ASP / asp : Fw;
    const iw = Fp / fw, ih = iw * ratio;
    const topY = pad + (AH - Fw * (ASP + HDR + BOT)) / 2 + Fw * HDR;
    const left = W / 2 - ((f[0] + f[2]) / 2000) * iw;
    const top = topY - (f[1] / 1000) * iw;
    page.style.position = "absolute";
    page.style.left = left + "px"; page.style.top = top + "px";
    page.style.setProperty("width", iw + "px", "");
    page.style.setProperty("height", ih + "px", "");
    page.classList.add("framed");
    // إظهار الإطار وما حوله فقط (سطر السورة والجزء وعلامة الحزب)، وإخفاء أطراف المسح البيضاء أو الداكنة خارجها
    const k = iw / 1000, cl = Math.max(0, f[0] * k - SIDE * Fw), cr = Math.max(0, iw - f[2] * k - SIDE * Fw),
      ct = Math.max(0, f[1] * k - HDR * Fw), cb = Math.max(0, ih - f[3] * k - BOT * Fw);
    page.style.clipPath = "inset(" + ct + "px " + cr + "px " + cb + "px " + cl + "px)";
    const svg0 = document.getElementById("mrHl");
    if (svg0) svg0.setAttribute("viewBox", "0 0 1000 " + Math.round(1000 * ratio));
    return;
  }
  page.style.position = ""; page.style.left = ""; page.style.top = ""; page.style.clipPath = ""; page.classList.remove("framed");
  const w = zoomed ? Math.min(fit * 1.8, 1600) : fit;
  page.style.setProperty("width", w + "px", zoomed ? "important" : "");
  page.style.setProperty("height", (w * ratio) + "px", zoomed ? "important" : "");
  const svg = document.getElementById("mrHl");
  if (svg) svg.setAttribute("viewBox", "0 0 1000 " + Math.round(1000 * ratio));
}
window.addEventListener("resize", () => { fitMushafPage(); });

function clearHighlight(){
  const svg = document.getElementById("mrHl");
  if (svg) svg.innerHTML = "";
  document.querySelectorAll("#mrTxt .ay.hl").forEach(e => e.classList.remove("hl"));
}
function findAyahOnPage(p, s, a){
  if (typeof MUSHAF_AYAT === "undefined" || !MUSHAF_AYAT[p]) return null;
  return MUSHAF_AYAT[p][2].find(x => x[0] === s && x[1] === a) || null;
}
const _lineCache = {};
function mushafLineCenters(p){
  // محاور أسطر الصفحة: تجميع كل أجزاء الآيات حسب ارتفاعها ثم أخذ الوسيط لكل سطر
  if (_lineCache[p]) return _lineCache[p];
  const d = MUSHAF_AYAT[p]; if (!d) return [];
  const dy = d[1], ys = [];
  d[2].forEach(it => { const f = it[2]; for (let i = 0; i < f.length; i += 4) ys.push((f[i+2] + f[i+3]) / 2); });
  ys.sort((x, y) => x - y);
  let gs = [], grp = [];
  ys.forEach(y => { if (grp.length && y - grp[grp.length - 1] > dy * 0.35) { gs.push(grp); grp = []; } grp.push(y); });
  if (grp.length) gs.push(grp);
  const med = g => g[Math.floor(g.length / 2)];
  for (;;) {   // دمج المجموعات المتقاربة حتى يبقى لكل سطر محور واحد
    let best = -1, bg = Infinity;
    for (let i = 1; i < gs.length; i++) { const gap = med(gs[i]) - med(gs[i - 1]); if (gap < dy * 0.65 && gap < bg) { bg = gap; best = i; } }
    if (best < 0) break;
    gs.splice(best - 1, 2, gs[best - 1].concat(gs[best]).sort((x, y) => x - y));
  }
  const out = gs.map(med);
  return (_lineCache[p] = out);
}
/* نموذج كل سطر في الصفحة: خط مستقيم y = c + m·(x−500) مُطابَق على كل أجزاء السطر
   (صفحات المصحف مصوّرة فقد يميل السطر قليلًا، فيتبع التظليل ميل السطر نفسه بلا تعرّج) */
var _lineModels = {};
function mushafLineModels(p){
  if (_lineModels[p]) return _lineModels[p];
  const d = MUSHAF_AYAT[p]; if (!d) return [];
  const dy = d[1], pts = [];
  d[2].forEach(it => { const f = it[2]; for (let i = 0; i < f.length; i += 4) {
    const L = Math.max(1, f[i+1] - f[i]); pts.push({ x: (f[i] + f[i+1]) / 2, y: (f[i+2] + f[i+3]) / 2, w: L });
  } });
  const centers = mushafLineCenters(p);
  const groups = centers.map(() => []);
  pts.forEach(pt => { let bi = -1, bd = Infinity; centers.forEach((c, i) => { const e = Math.abs(c - pt.y); if (e < bd) { bd = e; bi = i; } }); if (bi >= 0 && bd <= dy * 0.7) groups[bi].push(pt); });
  const fit = g => {   // انحدار موزون بطول الأجزاء
    let W = 0, X = 0, Y = 0; g.forEach(q => { W += q.w; X += q.w * q.x; Y += q.w * q.y; });
    const mx = X / W, my = Y / W; let sxx = 0, sxy = 0;
    g.forEach(q => { sxx += q.w * (q.x - mx) ** 2; sxy += q.w * (q.x - mx) * (q.y - my); });
    const span = Math.max(...g.map(q => q.x)) - Math.min(...g.map(q => q.x));
    return { mx, my, m: sxx > 0 && span >= 300 ? sxy / sxx : null };
  };
  const fits = groups.map(g => g.length ? fit(g) : null);
  const slopes = fits.filter(f => f && f.m !== null).map(f => f.m).sort((x, y) => x - y);
  const pageM = slopes.length ? slopes[Math.floor(slopes.length / 2)] : 0;   // ميل الصفحة (الوسيط)
  // ميل واحد للصفحة كلها (الصفحة المصوّرة تميل كتلةً واحدة)
  // الميل المقيس من صورة الصفحة أدق من بيانات المواضع (إن وُجد)
  const IL = typeof MUSHAF_LINES !== "undefined" ? MUSHAF_LINES[p] : null;
  const m = IL ? IL[0] : Math.max(-0.05, Math.min(0.05, pageM));
  // بعد إزالة الميل تتجمّع أجزاء السطر الواحد متقاربة، ثم نجمعها أسطرًا (بلا خلط سطرين)
  const vals = pts.map(q => ({ v: q.y - m * (q.x - 500), w: q.w })).sort((x, y) => x.v - y.v);
  let cl = [], cur = [];
  vals.forEach(q => { if (cur.length && q.v - cur[cur.length - 1].v > dy * 0.4) { cl.push(cur); cur = []; } cur.push(q); });
  if (cur.length) cl.push(cur);
  const wmed = g => { const W = g.reduce((t, q) => t + q.w, 0); let acc = 0; for (const q of g) { acc += q.w; if (acc >= W / 2) return q.v; } return g[0].v; };
  const wsum = g => g.reduce((t, q) => t + q.w, 0);
  const join = (i, j) => { cl.splice(Math.min(i, j), 2, cl[Math.min(i, j)].concat(cl[Math.max(i, j)]).sort((x, y) => x.v - y.v)); };
  for (let changed = true; changed;) {   // جزءان من سطر واحد تباعدا قليلًا: يُدمجان (الأسطر الحقيقية متباعدة نحو سطر كامل)
    changed = false;
    for (let i = 1; i < cl.length; i++) if (wmed(cl[i]) - wmed(cl[i - 1]) < dy * 0.7) { join(i - 1, i); changed = true; break; }
  }
  for (let changed = true; changed && cl.length > 1;) {   // مجموعة صغيرة جدًا (جزء شاذ) تُضم لأقرب سطر
    changed = false;
    const ws = cl.map(wsum), medW = ws.slice().sort((x, y) => x - y)[Math.floor(ws.length / 2)];
    for (let i = 0; i < cl.length; i++) if (ws[i] < medW * 0.2) {
      const up = i > 0 ? wmed(cl[i]) - wmed(cl[i - 1]) : Infinity, dn = i < cl.length - 1 ? wmed(cl[i + 1]) - wmed(cl[i]) : Infinity;
      if (Math.min(up, dn) < dy * 0.75) { join(i, up <= dn ? i - 1 : i + 1); changed = true; break; }
    }
  }
  // محور كل سطر: من الصورة إن وُجد سطر مقيس قريب، وإلا الوسيط الموزون من البيانات
  // أسطر النص فقط (لا عنوان السورة ولا البسملة ولا رأس الصفحة) حتى لا يُلوَّن غير النص
  const TC = IL ? (IL[2] && IL[2].length >= 3 ? IL[2].map(i => IL[1][i]) : IL[1]) : null;
  const snap = c => { if (!TC) return c; let b = c, bd = dy * 0.45; TC.forEach(v => { const e = Math.abs(v - c); if (e < bd) { bd = e; b = v; } }); return b; };
  const out = cl.map(g => ({ c: snap(wmed(g)), m }));   // وسيط موزون: لا يتأثر بأشكال الحروف الصاعدة والنازلة
  return (_lineModels[p] = out);
}
/* أسطر الآية كما في البيانات: الأجزاء مرتبة من اليسار لليمين داخل السطر، وبداية سطر جديد حين يعود x للخلف */
function ayahRows(f, dy){
  const rows = []; let cur = null;
  for (let i = 0; i < f.length; i += 4) {
    const seg = { l: f[i], r: f[i+1], x: (f[i] + f[i+1]) / 2, y: (f[i+2] + f[i+3]) / 2, w: Math.max(1, f[i+1] - f[i]) };
    // سطر جديد: عاد x للخلف، أو قفز الارتفاع قفزة سطر (آية تنتهي يسار سطر وتكمل يمين الذي يليه)
    if (!cur || seg.l < cur.r - 20 || (dy && seg.y - cur.y > dy * 0.6)) { cur = { segs: [] }; rows.push(cur); }
    cur.segs.push(seg); cur.r = seg.r; cur.y = seg.y;
  }
  return rows;
}
function mushafLattice(p){ const L = mushafLineModels(p); return { m: L.length ? L[0].m : 0, c0: 0, sp: MUSHAF_AYAT[p][1] }; }   // للفحص فقط
/* أشرطة تظليل آية في صفحة: شريط مستقيم واحد لكل سطر من أسطر الآية، على ميل الصفحة.
   أسطر الآية متتالية دائمًا؛ فإن جاءت بيانات سطر غير دقيقة (تكرار أو قفز) نضبطها على أسطر متتالية */
function ayahBands(p, f){
  const d = MUSHAF_AYAT[p], dy = d[1], lines = mushafLineModels(p);
  const m = lines.length ? lines[0].m : 0, C = lines.map(L => L.c);
  const rows = ayahRows(f, dy);
  const vs = rows.map(r => { const a = r.segs.map(q => ({ v: q.y - m * (q.x - 500), w: q.w })).sort((x, y) => x.v - y.v);
    const W = a.reduce((t, q) => t + q.w, 0); let acc = 0; for (const q of a) { acc += q.w; if (acc >= W / 2) return q.v; } return a[0].v; });
  const near = v => { let bi = -1, bd = Infinity; C.forEach((c, k) => { const e = Math.abs(c - v); if (e < bd) { bd = e; bi = k; } }); return bd <= dy * 0.5 ? bi : -1; };
  let idx = vs.map(near);
  const consecutive = idx.every((k, i) => k >= 0 && (i === 0 || k === idx[i - 1] + 1));
  if (!consecutive && C.length >= rows.length) {
    let best = -1, bc = Infinity;
    for (let j = 0; j + rows.length <= C.length; j++) { const c = vs.reduce((t, v, i) => t + Math.abs(v - C[j + i]), 0); if (c < bc) { bc = c; best = j; } }
    if (best >= 0 && bc / rows.length < dy * 0.5) idx = vs.map((v, i) => best + i);
  }
  const bh = dy * 0.8;   // أرفع قليلًا: لا يلامس السطر المجاور
  const ang = Math.atan(m) * 180 / Math.PI;
  const bands = new Map();
  rows.forEach((r, i) => {
    const key = idx[i] >= 0 ? "L" + idx[i] : "Y" + Math.round(vs[i]);
    const b = bands.get(key) || { l: Infinity, r: -Infinity, c: idx[i] >= 0 ? C[idx[i]] : vs[i] };
    r.segs.forEach(q => { b.l = Math.min(b.l, q.l); b.r = Math.max(b.r, q.r); });
    bands.set(key, b);
  });
  return [...bands.values()].map(b => {
    const l = b.l - 4, rr = b.r + 4, cx = (l + rr) / 2, cy = b.c + m * (cx - 500);
    const half = (rr - l) / 2 * Math.abs(Math.sin(Math.atan(m)));
    return { x: l, w: Math.max(8, rr - l), cx, cy, h: bh, ang, top: cy - bh / 2 - half, bottom: cy + bh / 2 + half };
  });
}
function bandRectSvg(b, cls){
  return `<rect x="${b.x.toFixed(1)}" y="${(b.cy - b.h / 2).toFixed(1)}" width="${b.w.toFixed(1)}" height="${b.h.toFixed(1)}" rx="6" ry="6"${cls ? ` class="${cls}"` : ""} transform="rotate(${b.ang.toFixed(3)} ${b.cx.toFixed(1)} ${b.cy.toFixed(1)})"/>`;
}

function highlightAyah(s, a, keep){
  if (!keep) clearHighlight();
  if (mushafMode() === "text") { highlightTxtAyah(s, a); return; }
  const item = findAyahOnPage(mushafPage, s, a);
  const svg = document.getElementById("mrHl");
  if (!item || !svg) return;
  if (keep) {   // تظليل إضافي (تحديد عدة آيات) دون تحريك الصفحة
    ayahBands(mushafPage, item[2]).forEach(b => svg.insertAdjacentHTML("beforeend", bandRectSvg(b, "hl-in")));
    return;
  }
  let top = Infinity, bottom = -Infinity;
  // تظليل مستقيم: شريط واحد لكل سطر يتبع ميل السطر في الصفحة المصوّرة
  ayahBands(mushafPage, item[2]).forEach(b => {
    const rc = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    rc.setAttribute("x", b.x); rc.setAttribute("width", b.w);
    rc.setAttribute("y", b.cy - b.h / 2); rc.setAttribute("height", b.h);
    rc.setAttribute("rx", 6); rc.setAttribute("ry", 6);
    rc.setAttribute("transform", `rotate(${b.ang} ${b.cx} ${b.cy})`);
    rc.setAttribute("class", "hl-in");
    svg.appendChild(rc);
    top = Math.min(top, b.top); bottom = Math.max(bottom, b.bottom);
  });
  // في وضع التكبير: نحرّك الصفحة لتبقى الآية ظاهرة
  const r = document.getElementById("mushafReader");
  const stage = document.getElementById("mrStage");
  const page = document.getElementById("mrPage");
  if (r && r.classList.contains("zoomed") && stage && page) {
    const k = page.clientWidth / 1000;
    const y1 = page.offsetTop + top * k, y2 = page.offsetTop + bottom * k;
    if (y1 < stage.scrollTop + 10 || y2 > stage.scrollTop + stage.clientHeight - 10) {
      stage.scrollTo({ top: Math.max(0, y1 - 40), behavior: "smooth" });
    }
  }
}
function ayahAtPoint(clientX, clientY){
  if (mushafMode() === "text") {
    const el = document.elementFromPoint(clientX, clientY);
    const ay = el && el.closest ? el.closest("#mrTxt .ay") : null;
    return ay ? [+ay.dataset.s, +ay.dataset.a] : null;
  }
  if (typeof MUSHAF_AYAT === "undefined") return null;
  const page = document.getElementById("mrPage");
  const rect = page.getBoundingClientRect();
  const x = (clientX - rect.left) / rect.width * 1000;
  const y = (clientY - rect.top) / rect.width * 1000;
  const [h, dy, list] = MUSHAF_AYAT[mushafPage];
  for (const [s, a, f] of list) {
    for (let i = 0; i < f.length; i += 4) {
      const [l, r, yl, yr] = [f[i], f[i+1], f[i+2], f[i+3]];
      if (x < l || x > r) continue;
      const yc = yl + (yr - yl) * (x - l) / Math.max(1, r - l);
      if (Math.abs(y - yc) <= dy * 0.5) return [s, a];
    }
  }
  return null;
}

/* ---------- التشغيل ---------- */
function updateReciteUI(msg){
  const bar = document.getElementById("mrAudio");
  bar?.classList.toggle("hidden", !recite.active);
  document.getElementById("mrPlayBtn")?.classList.toggle("playing", recite.active);
  const pb = document.getElementById("raPlay");
  if (pb) { pb.textContent = recite.playing ? "⏸" : "▶"; pb.setAttribute("aria-label", recite.playing ? "إيقاف مؤقت" : "تشغيل"); }
  document.getElementById("raRepeat")?.classList.toggle("on", recite.repeat || reciteRange.on);
  const info = document.getElementById("raAyah");
  if (info) {
    if (msg) info.textContent = msg;
    else if (recite.s) {
      const name = quranSurahs[recite.s - 1].n;
      info.textContent = (recite.phase === "basmala" ? "سورة " + name + " · البسملة" : "سورة " + name + " · الآية " + recite.a)
        + (reciteRange.on ? " · تكرار " + reciteRange.loop + "/" + reciteRange.times : "");
    }
  }
}

/* 🔓 فتح الصوت داخل ضغطة المستخدم نفسها (قبل أي انتظار):
   في التطبيق المثبّت وبعض المتصفحات يُرفض التشغيل إذا بدأ بعد تحميل البيانات */
const SILENT_WAV = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
function unlockReciteAudio(){
  ensureReciteAudio();
  if (recite.unlocked) return;
  try {
    recite.silent = true;
    recite.audio.muted = true;
    recite.audio.src = SILENT_WAV;
    const p = recite.audio.play();
    const done = () => { recite.audio.muted = false; recite.silent = false; recite.unlocked = true; };
    if (p && p.then) p.then(done, done); else done();
  } catch (e) { recite.audio.muted = false; recite.silent = false; }
}

async function toggleRecite(){
  if (recite.active) { stopRecite(); return; }
  unlockReciteAudio();

  try { await loadAyatData(); } catch (e) {
    if (typeof showToast === "function") showToast("تعذّر تحميل بيانات الآيات. تأكد من الاتصال.");
    return;
  }
  buildAyatIndex();
  const first = MUSHAF_AYAT[mushafPage][2][0];
  recite.active = true;
  hideListenResume();
  playAyah(first[0], first[1], true);
}

function playAyah(s, a, withBasmala){
  recite.s = s; recite.a = a;
  const p = recite.index[s * 1000 + a];
  if (p && p !== mushafPage) showMushafPage(p, true);
  const needBasmala = withBasmala && a === 1 && s !== 1 && s !== 9;
  recite.phase = needBasmala ? "basmala" : "ayah";
  if (needBasmala) clearHighlight(); else highlightAyah(s, a);
  startAudio(needBasmala ? ayahUrl(1, 1) : ayahUrl(s, a));
  // تجهيز الآية التالية مسبقًا
  const nx = nextAyahOf(s, a);
  if (nx) { recite.next = new Audio(); recite.next.preload = "auto"; recite.next.src = ayahUrl(nx[0], nx[1]); }
  setMediaSession();
}

/* مصادر احتياطية لنفس التلاوة (الحصري مرتّل): إن تعذّر مصدر جُرّب الذي بعده */
/* مصدر احتياطي للتلاوة نفسها (الحصري مرتّلًا): يُستخدم تلقائيًا فقط إذا تعذّر EveryAyah */
function altAyahUrl(url, step){
  const m = /(\d{3})(\d{3})\.mp3$/.exec(url || "");
  if (!m) return null;
  const s = +m[1], a = +m[2];
  if (step === 1) return "https://mirrors.quranicaudio.com/everyayah/Husary_128kbps/" + m[1] + m[2] + ".mp3";
  if (step === 2 && recite.counts && recite.counts[s]) {
    let g = a; for (let i = 1; i < s; i++) g += recite.counts[i] || 0;
    return "https://cdn.islamic.network/quran/audio/128/ar.husary/" + g + ".mp3";
  }
  return null;
}
function ensureReciteAudio(){
  if (recite.audio) return;
  recite.audio = new Audio();
  recite.audio.preload = "auto";
  recite.audio.setAttribute("playsinline", "");
  const isSilent = () => !!recite.silent;
  recite.audio.addEventListener("ended", () => { if (!isSilent()) onAyahEnded(); });
  recite.audio.addEventListener("error", () => {
    if (isSilent()) return;
    const failed = recite.curTry, au = recite.audio;
    // نتأكد أن الخطأ حقيقي في المصدر الحالي (وليس من تبديل سريع بين الآيات)
    setTimeout(() => {
      if (recite.curTry !== failed || au.src !== new URL(failed, location.href).href) return;
      if (!au.error || au.error.code === 1 || au.readyState > 0) return;
      reciteFallback();
    }, 150);
  });
  recite.audio.addEventListener("playing", () => { if (!isSilent()) { clearTimeout(recite.stallT); recite.playing = true; updateReciteUI(); reciteSoundHint(); } });
  recite.audio.addEventListener("pause", () => { if (!isSilent()) { recite.playing = false; updateReciteUI(); } });
}
/* 🔊 تنبيه لمرة واحدة: بعض المتصفحات تكتم صوت المواقع دون أي رسالة */
function reciteSoundHint(){
  try {
    if (localStorage.getItem("reciteHint")) return;
    localStorage.setItem("reciteHint", "1");
  } catch (e) { return; }
  if (typeof showToast === "function") showToast("🔊 إذا لم تسمع التلاوة: ارفع صوت الوسائط، وتأكد أن الصوت مسموح للموقع في إعدادات المتصفح");
}
function reciteFallback(){
    const step = (recite.srcStep || 0) + 1;
    const alt = altAyahUrl(recite.baseUrl, step);
    if (alt) {
      recite.srcStep = step;
      recite.curTry = alt;
      recite.audio.src = alt;
      playCurrent();
      return;
    }
    recite.playing = false;
    updateReciteUI("تعذّر تشغيل التلاوة. تأكد من الاتصال بالإنترنت، وأن الصوت مسموح للموقع في إعدادات المتصفح، ثم اضغط ▶");
}
function startAudio(url){
  ensureReciteAudio();
  recite.silent = false; recite.audio.muted = false;
  recite.baseUrl = url; recite.srcStep = 0; recite.curTry = url;
  recite.playing = true;
  updateReciteUI();
  // التلاوة المحفوظة على الجهاز أولًا (تعمل دون إنترنت)
  const k = audioKey(url), m = /(\d{3})\d{3}\.mp3$/.exec(url || ""), sv = m ? +m[1] : 0;
  const cached = k && offlineAudio.get(k);
  if (cached || (sv && (audioDlSet().has(sv) || audioPartSet().has(sv) || k === ayahUrl(1, 1)))) {
    if (cached) { recite.curTry = cached; recite.audio.src = cached; playCurrent(); return; }
    offlineAudioUrl(url).then(u => {
      if (recite.baseUrl !== url) return;
      recite.curTry = u || url; recite.audio.src = u || url; playCurrent();
    });
    return;
  }
  recite.audio.src = url;
  playCurrent();
}
/* تشغيل المصدر الحالي، وإن لم يبدأ خلال 8 ثوانٍ (مصدر بطيء أو محجوب) يُجرّب المصدر الاحتياطي */
function playCurrent(){
  clearTimeout(recite.stallT);
  const tryUrl = recite.curTry;
  recite.stallT = setTimeout(() => {
    if (!recite.active || recite.curTry !== tryUrl || !recite.audio || recite.audio.currentTime > 0) return;
    reciteFallback();
  }, 8000);
  const pr = recite.audio.play();
  if (pr && pr.catch) pr.catch(err => {
    if (err && err.name === "NotAllowedError") { clearTimeout(recite.stallT); recite.playing = false; updateReciteUI("اضغط ▶ لبدء التلاوة"); }
    else if (err && err.name === "NotSupportedError" && recite.curTry === tryUrl) reciteFallback();
  });
}

function nextAyahOf(s, a){
  if (a < (recite.counts[s] || 0)) return [s, a + 1];
  if (s < 114) return [s + 1, 1];
  return null;
}

function onAyahEnded(){
  if (!recite.active) return;
  if (recite.phase === "basmala") {
    recite.phase = "ayah";
    highlightAyah(recite.s, recite.a);
    startAudio(ayahUrl(recite.s, recite.a));
    updateReciteUI();
    return;
  }
  if (recite.repeat) { startAudio(ayahUrl(recite.s, recite.a)); return; }
  // ورد الحفظ: قائمة آيات بترتيب الخطة (قد تكون السور بترتيب عكسي: الناس ثم الفلق…)، تتكرر ثم تتوقف عند آخر آية
  if (reciteTimer.mode === "list" && Array.isArray(reciteTimer.list) && reciteTimer.list.length) {
    const L = reciteTimer.list; let i = reciteTimer.idx;
    if (L[i] !== recite.s * 1000 + recite.a) i = L.indexOf(recite.s * 1000 + recite.a);
    if (i < 0) { clearReciteTimer(); }
    else {
      const EN = currentLang() === "en";
      if ((reciteTimer.each || 1) > 1 && (reciteTimer.eachDone || 1) < reciteTimer.each) { reciteTimer.eachDone = (reciteTimer.eachDone || 1) + 1; startAudio(ayahUrl(recite.s, recite.a)); updateReciteUI(); return; }
      reciteTimer.eachDone = 1;
      if (i + 1 < L.length) { reciteTimer.idx = i + 1; const k = L[i + 1]; playAyah(Math.floor(k / 1000), k % 1000, true); updateReciteUI(); return; }
      if (reciteTimer.loop < reciteTimer.loops) {
        reciteTimer.loop++; reciteTimer.idx = 0;
        if (typeof showToast === "function") showToast(EN ? "🔁 Repeat " + reciteTimer.loop + " of " + reciteTimer.loops : "🔁 التكرار " + numL(reciteTimer.loop) + " من " + numL(reciteTimer.loops));
        playAyah(Math.floor(L[0] / 1000), L[0] % 1000, true); updateReciteUI(); return;
      }
      const msg = reciteTimer.msg; stopRecite(); clearReciteTimer();
      if (msg && typeof showToast === "function") showToast(msg);
      return;
    }
  }
  const rn = rangeNext();
  if (rn === null) { stopRecite(); if (typeof showToast === "function") showToast("✅ انتهى تكرار المقطع"); return; }
  if (rn) {
    if (rn[2]) { startAudio(ayahUrl(rn[0], rn[1])); updateReciteUI(); return; }
    playAyah(rn[0], rn[1], rn[1] !== recite.a + 1); updateReciteUI(); return;
  }
  const nx = nextAyahOf(recite.s, recite.a);
  if (timerStopsAfter(recite.s, recite.a, nx)) { const m = reciteTimer.mode, msg = reciteTimer.msg; stopRecite(); if (m === "upto") clearReciteTimer(); if (typeof showToast === "function" && (m !== "upto" || msg)) showToast(m === "upto" ? msg : "⏲ توقفت التلاوة حسب المؤقت"); return; }
  if (!nx) { stopRecite(); if (typeof showToast === "function") showToast("صدق الله العظيم"); return; }
  playAyah(nx[0], nx[1], true);
}

function reciteToggle(){
  if (!recite.audio) return;
  if (recite.playing) recite.audio.pause();
  else {
    if (recite.audio.error || !recite.audio.src) playAyah(recite.s, recite.a, false);
    else { recite.audio.muted = false; recite.audio.play().catch(() => {}); }
  }
}
function toggleReciteRepeat(){
  recite.repeat = !recite.repeat;
  updateReciteUI();
  if (typeof showToast === "function") showToast(recite.repeat ? "🔁 تكرار الآية مفعّل" : "أُلغي تكرار الآية");
}
function stopRecite(){
  if (recite.active && recite.s && recite.a) { try { localStorage.setItem("reciteLast", JSON.stringify({ s: recite.s, a: recite.a, t: Date.now() })); } catch (e) {} }
  recite.active = false; recite.playing = false;
  setTimeout(() => { try { showListenResume(); } catch (e) {} }, 0);
  clearTimeout(recite.stallT);
  if (typeof clearReciteTimer === "function") clearReciteTimer();
  reciteRange.on = false;
  if (recite.audio) { recite.audio.pause(); recite.audio.removeAttribute("src"); recite.audio.load(); }
  recite.next = null;
  clearHighlight();
  updateReciteUI();
}
function setMediaSession(){
  if (!("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: "سورة " + quranSurahs[recite.s - 1].n + " – الآية " + recite.a,
      artist: "الشيخ محمود خليل الحصري",
      album: "المصحف المرتّل"
    });
    navigator.mediaSession.setActionHandler("play", () => recite.audio?.play());
    navigator.mediaSession.setActionHandler("pause", () => recite.audio?.pause());
    navigator.mediaSession.setActionHandler("nexttrack", () => { const n = nextAyahOf(recite.s, recite.a); if (n) playAyah(n[0], n[1], true); });
  } catch (e) {}
}

/* =========================================================
   🪟 نافذة سفلية عامة
   ========================================================= */
function openSheet(title, html){
  const sh = document.getElementById("sheet");
  document.getElementById("sheetTitle").textContent = title;
  const body = document.getElementById("sheetBody");
  if (typeof html === "string") body.innerHTML = html; else { body.innerHTML = ""; body.appendChild(html); }
  body.scrollTop = 0;
  sh.classList.remove("hidden");
  return body;
}
/* ☰ قائمة «المزيد» من الشريط السفلي */
function openMoreSheet(){
  const items = [
    ["prayersTime", "clock", "مواقيت الصلاة"],
    ["hadith", "hadith", "أحاديث من الصحيحين"],
    ["dua", "dua", "الدعاء"],
    ["library", "library", "المكتبة"],
    ["favorites", "star", "المفضلة"],
    ["settings", "settings", "الإعدادات"]
  ];
  const wrap = document.createElement("div");
  wrap.className = "more-grid";
  items.forEach(([route, ic, label]) => {
    const b = document.createElement("button");
    b.className = "more-item";
    b.innerHTML = icon(ic) + "<span></span>";
    b.querySelector("span").textContent = label;
    b.onclick = () => { closeSheet(); navigate(route); };
    wrap.appendChild(b);
  });
  if (typeof installAvailable === "function" && installAvailable()) {
    const b = document.createElement("button");
    b.className = "more-item";
    b.innerHTML = icon("download") + "<span>تثبيت التطبيق</span>";
    b.onclick = () => { closeSheet(); installApp(); };
    wrap.appendChild(b);
  }
  openSheet("المزيد", wrap);
}
function closeSheet(){
  document.getElementById("sheet")?.classList.add("hidden");
  if (typeof recListAudio !== "undefined" && recListAudio) { try { recListAudio.pause(); } catch (e) {} }
  if (ayahSel.menu) { ayahSel.menu = false; if (!recite.active && !ayahSel.picking) clearHighlight(); }
  if (tafsirState.open) { tafsirState.open = false; if (!recite.active) clearHighlight(); else if (recite.phase === "ayah") highlightAyah(recite.s, recite.a); }
}
function escHtml(t){ return String(t).replace(/[&<>"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[c])); }

/* 💬 نافذة تأكيد داخل التطبيق (بدل نافذة المتصفح التي تُظهر عنوان الموقع) */
function appDialog(msg, opts = {}){
  document.querySelector(".app-dlg")?.remove();
  const T = x => (typeof tr === "function" ? tr(x) : x);
  const d = document.createElement("div");
  d.className = "app-dlg";
  d.innerHTML = `<div class="app-dlg-box" role="alertdialog" aria-modal="true" aria-labelledby="appDlgMsg">
      <p id="appDlgMsg"></p>
      <div class="app-dlg-btns">
        ${opts.cancel === false ? "" : `<button class="app-dlg-no"></button>`}
        <button class="app-dlg-yes ${opts.danger ? "danger" : ""}"></button>
      </div></div>`;
  d.querySelector("#appDlgMsg").textContent = T(msg);
  d.querySelector(".app-dlg-yes").textContent = T(opts.yes || "حسنًا");
  const no = d.querySelector(".app-dlg-no"); if (no) no.textContent = T(opts.no || "تراجع");
  const close = () => { d.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = e => { if (e.key === "Escape") { close(); opts.onNo && opts.onNo(); } };
  d.querySelector(".app-dlg-yes").onclick = () => { close(); opts.onYes && opts.onYes(); };
  if (no) no.onclick = () => { close(); opts.onNo && opts.onNo(); };
  d.onclick = e => { if (e.target === d && opts.cancel !== false) { close(); opts.onNo && opts.onNo(); } };
  document.addEventListener("keydown", onKey);
  document.body.appendChild(d);
  (no || d.querySelector(".app-dlg-yes")).focus();
}
function appConfirm(msg, yes, onYes){ appDialog(msg, { yes, onYes, danger: true }); }
function appAlert(msg, onOk){ appDialog(msg, { cancel: false, onYes: onOk }); }

/* =========================================================
   📘 تفسير السعدي
   ========================================================= */
const tafsirCache = {};
const tafsirState = { open:false, s:0, a:0 };
const scriptLoads = {};
function loadScriptOnce(src){
  if (scriptLoads[src]) return scriptLoads[src];
  scriptLoads[src] = new Promise((res, rej) => {
    const sc = document.createElement("script");
    sc.src = src; sc.onload = () => res();
    sc.onerror = () => { delete scriptLoads[src]; sc.remove(); rej(new Error(src)); };
    document.head.appendChild(sc);
  });
  return scriptLoads[src];
}
async function loadTafsir(s){
  if (tafsirCache[s]) return tafsirCache[s];
  if (!(self.TAFSIR_DATA && self.TAFSIR_DATA[s])) await loadScriptOnce("tafsir/" + pad3(s) + ".js");
  tafsirCache[s] = self.TAFSIR_DATA[s];
  return tafsirCache[s];
}
function formatTafsir(t){
  // {5} رقم الآية، {نص} آية مقتبسة
  return escHtml(t)
    .replace(/\{(\d+(?:\s*[-ـ–]\s*\d+)?)\}/g, '<span class="tf-no">($1)</span>')
    .replace(/\{([^{}]+)\}/g, '<span class="tf-q">﴿$1﴾</span>')
    .split(/\n+/).map(p => "<p>" + p + "</p>").join("");
}
/* تفسير الآية المختارة فقط: السعدي يفسّر أحيانًا عدة آيات في مقطع واحد، وفيه علامة {رقم} عند بداية كل آية،
   فنعرض جزء الآية وحدها (أو الآيات التي فسّرها معًا) دون تغيير أي كلمة من النص */
function tafsirPart(d, a, s){
  const k = d.i[a - 1], t = d.t[k] || "";
  const segFirst = d.i.indexOf(k) + 1, segLast = d.i.lastIndexOf(k) + 1;
  const re = /(^|\n)[^\S\n]*\{(\d+)(?:\s*[-ـ–]\s*(\d+))?\}/g; const ms = []; let m;
  while ((m = re.exec(t))) ms.push({ pos: m.index + m[1].length, x: +m[2], y: m[3] ? +m[3] : +m[2] });
  if (!ms.length || segFirst === segLast) return { text: t, first: segFirst, last: segLast, k, note: "" };
  const cut = j => t.slice(j === 0 ? 0 : ms[j].pos, j + 1 < ms.length ? ms[j + 1].pos : t.length).trim();
  let j = ms.findIndex(o => a >= o.x && a <= o.y);
  if (j >= 0) return { text: cut(j), first: ms[j].x, last: ms[j].y, k, note: "" };
  // الآية بلا علامة خاصة (نادر): نبحث عن الجزء الذي يقتبس أول كلماتها، وإلا نعرض المقطع كاملًا
  try {
    const row = s && self.QURAN_TEXT && self.QURAN_TEXT.find(x => x[0] === s && x[1] === a);
    if (row) {
      const w = normalizeAr(row[2]).split(" ").slice(0, 2).join(" ");
      j = ms.findIndex((o, i) => (cut(i).match(/\{[^{}]+\}/g) || []).some(q => normalizeAr(q.slice(1, -1)).startsWith(w)));
      if (j >= 0 && w.length > 3) {
        const o = ms[j], lab = o.x === o.y ? "الآية " + o.x : "الآيات " + o.x + "–" + o.y;
        return { text: cut(j), first: a, last: a, k, note: "فسّر الشيخ هذه الآية ضمن تفسير " + lab + "." };
      }
    }
  } catch (e) {}
  return { text: t, first: segFirst, last: segLast, k, note: "" };
}
async function openTafsir(s, a){
  if (!s || !a) return;
  try { await loadAyatData(); buildAyatIndex(); } catch (e) {}
  tafsirState.open = true; tafsirState.s = s; tafsirState.a = a;
  const name = quranSurahs[s - 1].n;
  const body = openSheet("تفسير السعدي · سورة " + name + " · الآية " + a, '<p class="tf-loading">جارٍ تحميل التفسير…</p>');
  if (typeof MUSHAF_AYAT !== "undefined" && recite.index && recite.index[s * 1000 + a] === mushafPage) highlightAyah(s, a);
  try {
    const d = await loadTafsir(s);
    if (tafsirState.s !== s || tafsirState.a !== a) return;
    try { if (!self.QURAN_TEXT) await loadScriptOnce("js/quran-text.js"); } catch (e) {}
    if (tafsirState.s !== s || tafsirState.a !== a) return;
    const P = tafsirPart(d, a, s), k = P.k;
    // الآيات التي يشملها هذا الجزء من التفسير (آية واحدة غالبًا)
    const first = P.first, last = P.last;
    const range = P.note ? `<p class="tf-range">${escHtml(P.note)}</p>` : first === last ? "" : `<p class="tf-range">يشمل هذا التفسير الآيات ${first}–${last}، فسّرها الشيخ معًا</p>`;
    const cnt = recite.counts ? recite.counts[s] : d.i.length;
    const intro = d.v && d.v[k] ? `<details class="tf-intro"><summary>مقدمة المجلد من الكتاب</summary><div class="tf-text">${formatTafsir(d.v[k])}</div></details>` : "";
    let enV = "";
    if (enTr()) { try { if (!self.QURAN_EN) await loadScriptOnce("js/quran-en.js"); const QE = self.QURAN_EN || {};
      const ays = []; for (let x = first; x <= last; x++) ays.push(x);
      const vs = ays.map(x => QE[s + ":" + x]).filter(Boolean);
      if (vs.length) { const multi = vs.length > 1;
        const blk = enBlock(vs.map((v, i) => (multi ? "(" + ays[i] + ") " : "") + v[0]).join(" "), EN_SRC.Q, false, vs.map((v, i) => v[1] ? (multi ? "(" + ays[i] + ") " : "") + v[1] : "").filter(Boolean).join("\n"));
        blk.classList.add("tf-en"); enV = blk.outerHTML; } } catch (e) {} }
    if (tafsirState.s !== s || tafsirState.a !== a) return;
    let tadCtxOn = false;
    try {
      const tt = (mushafCtx === "tad" || pendingCtx === "tad") ? tadActive() : null;
      if (tt) {
        // التفسير قد يشمل عدة آيات معًا: يكفي أن تكون إحداها من الورد
        const list = tadWirdAyat(tt), g0 = ayahGI(s, first), g1 = ayahGI(s, last);
        const inW = list.filter(g => g >= g0 && g <= g1);
        if (inW.length) { tadCtxOn = true; const gi = inW[inW.length - 1]; const r = tadResume(tt); if (!r || r.gi === undefined || list.indexOf(r.gi) < list.indexOf(gi)) tadResumeSet({ gi }); }
      }
    } catch (e) {}
    let atFirst = s === 1 && first === 1, atLast = false;
    if (tadCtxOn) { try { const lst = tadWirdAyat(tadActive()), g0 = ayahGI(s, first), g1 = ayahGI(s, last); atFirst = lst[0] >= g0 && lst[0] <= g1; atLast = lst[lst.length - 1] >= g0 && lst[lst.length - 1] <= g1; } catch (e) {} }
    body.innerHTML = enV + range + intro + `<div class="tf-text">${formatTafsir(P.text)}</div>
      <div class="sheet-actions">
        <button onclick="tafsirStep(-1)" ${ atFirst ? "disabled" : "" }>▶ السابق</button>
        <button onclick="playFromTafsir()">🎧 استمع للآية</button>
        <button onclick="shareTafsir()">📋 نسخ / مشاركة</button>
        ${atLast ? "" : `<button onclick="tafsirStep(1)" ${ (s === 114 && last === cnt) ? "disabled" : "" }>التالي ◀</button>`}
      </div>
      ${(() => { const v = ayahTadGet(s, first); return `<details class="tf-tad"${v ? " open" : ""}><summary>✍️ ${tsbL("تدبّر هذه الآية", "Reflect on this verse")} <small>${tsbL("(اختياري)", "(optional)")}</small></summary>
        <textarea class="td-note" rows="3" placeholder="${tsbL("يُحفظ في جهازك تلقائيًا، ويظهر في دفتر التدبّر", "Saved automatically on your device and shown in the notebook")}" oninput="saveAyahTad(${s},${first},this.value); tdGrow(this)" onfocus="tdGrow(this)">${escHtml(v)}</textarea>
        <label class="tf-show"><input type="checkbox" ${ayahTadShowGet(s, first) ? "checked" : ""} onchange="setAyahTadShow(${s},${first},this.checked)"> ${tsbL("أظهر نص الآية مع تدبّري في الدفتر", "Show the verse text with my reflection in the notebook")}</label></details>`; })()}
      ${tadCtxOn && atLast ? `<div class="sheet-actions"><button class="primary" onclick="closeSheet(); tadDoneFromReader()">${tsbL("تدبّرت هذا الورد ✓", "I reflected on this portion ✓")}</button></div>` : ""}
      <p class="tf-src">المصدر: تيسير الكريم الرحمن في تفسير كلام المنان، للشيخ عبد الرحمن بن ناصر السعدي.</p>`;
    body.dataset.first = first; body.dataset.last = last;
  } catch (e) {
    body.innerHTML = '<p class="tf-loading">تعذّر تحميل تفسير هذه السورة. للقراءة بدون إنترنت: افتح الإعدادات وأنت متصل، واضغط «تحميل المصحف والتفسير».</p>';
  }
}
/* مشاركة الآية مع تفسيرها: نص الآيات من Tanzil دون تعديل، ثم تفسير السعدي */
function tafsirPlain(t){
  return String(t || "")
    .replace(/\{(\d+(?:\s*[-ـ–]\s*\d+)?)\}/g, "($1)")
    .replace(/\{([^{}]+)\}/g, "﴿$1﴾")
    .replace(/\n{2,}/g, "\n").trim();
}
async function shareTafsir(){
  const s = tafsirState.s, body = document.getElementById("sheetBody");
  const d = tafsirCache[s]; if (!d || !body) return;
  const first = +body.dataset.first, last = +body.dataset.last;
  let ayat = "";
  try {
    if (!self.QURAN_TEXT) await loadScriptOnce("js/quran-text.js");
    const parts = self.QURAN_TEXT.filter(x => x[0] === s && x[1] >= first && x[1] <= last)
      .map(x => x[2] + " (" + toArabicDigits(x[1]) + ")");
    if (parts.length) ayat = "﴿ " + parts.join(" ") + " ﴾\n[سورة " + quranSurahs[s - 1].n + ": " + toArabicDigits(first) + (last > first ? "–" + toArabicDigits(last) : "") + "]\n\n";
  } catch (e) {}
  const text = ayat + "تفسير السعدي:\n" + tafsirPlain(tafsirPart(d, first, s).text) + "\n\nالمصدر: تيسير الكريم الرحمن في تفسير كلام المنان، للشيخ عبد الرحمن بن ناصر السعدي.";
  handleDuaCopy(text, "تفسير السعدي · سورة " + quranSurahs[s - 1].n);
}
async function tafsirStep(dir){
  const body = document.getElementById("sheetBody");
  const s = tafsirState.s;
  const d = tafsirCache[s]; if (!d) return;
  let ns = s, na;
  if (dir > 0) {
    na = +body.dataset.last + 1;
    if (na > d.i.length) { if (s >= 114) return; ns = s + 1; na = 1; }
  } else {
    na = +body.dataset.first - 1;
    if (na < 1) { if (s <= 1) return; ns = s - 1; na = (recite.counts && recite.counts[ns]) || (await loadTafsir(ns)).i.length; }
  }
  // انتقل إلى صفحة الآية إن كانت في صفحة أخرى
  if (recite.index && recite.index[ns * 1000 + na] && recite.index[ns * 1000 + na] !== mushafPage && !document.getElementById("mushafReader").classList.contains("hidden")) {
    showMushafPage(recite.index[ns * 1000 + na]);
  }
  openTafsir(ns, na);
}
async function playFromTafsir(){
  unlockReciteAudio();
  const { s, a } = tafsirState;
  const body = document.getElementById("sheetBody");
  const first = +(body && body.dataset.first) || a, last = +(body && body.dataset.last) || a;
  closeSheet();
  if (!recite.active) {
    try { await loadAyatData(); } catch (e) { return; }
    buildAyatIndex(); recite.active = true;
  }
  // «استمع للآية»: تُقرأ الآية التي تقرأ تفسيرها فقط ثم تتوقف
  reciteTimer.mode = "upto"; reciteTimer.stopKey = s * 1000 + last; reciteTimer.msg = "";
  playAyah(s, first, true);
}

/* ضغطة مطوّلة على آية = تفسيرها */
(function setupLongPress(){
  const stage = document.getElementById("mrStage");
  if (!stage) return;
  let timer = null, sx = 0, sy = 0, fired = false;
  const start = (x, y) => {
    fired = false; sx = x; sy = y;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try { await loadAyatData(); buildAyatIndex(); } catch (e) { return; }
      const hit = ayahAtPoint(sx, sy);
      if (hit) { fired = true; if (navigator.vibrate) navigator.vibrate(15); openTafsir(hit[0], hit[1]); }
    }, 550);
  };
  const cancel = () => clearTimeout(timer);
  stage.addEventListener("touchstart", e => { if (e.touches.length === 1) start(e.touches[0].clientX, e.touches[0].clientY); else cancel(); }, { passive: true });
  stage.addEventListener("touchmove", e => { const t = e.touches[0]; if (Math.hypot(t.clientX - sx, t.clientY - sy) > 10) cancel(); }, { passive: true });
  stage.addEventListener("touchend", cancel, { passive: true });
  stage.addEventListener("mousedown", e => { if (e.button === 0) start(e.clientX, e.clientY); });
  stage.addEventListener("mouseup", cancel);
  stage.addEventListener("mouseleave", cancel);
  stage.addEventListener("contextmenu", e => e.preventDefault());
  // منع النقرة العادية بعد الضغطة المطوّلة
  stage.addEventListener("click", e => { if (fired) { e.stopImmediatePropagation(); fired = false; } }, true);
})();

/* =========================================================
   ⏲ مؤقت إيقاف التلاوة
   ========================================================= */
const reciteTimer = { mode:"", until:0, handle:null };
function openTimerSheet(){
  const cur = reciteTimer.mode;
  const left = cur === "time" ? Math.max(0, Math.round((reciteTimer.until - Date.now()) / 60000)) : 0;
  const opt = (m, label) => `<button class="opt ${cur === m ? "on" : ""}" onclick="setReciteTimer('${m}')">${label}</button>`;
  openSheet("⏲ إيقاف التلاوة تلقائيًا", `
    ${cur ? `<p class="tf-range">المؤقت الحالي: ${cur === "time" ? "بعد " + left + " دقيقة تقريبًا" : cur === "surah" ? "عند نهاية السورة" : "عند نهاية الصفحة"}</p>` : ""}
    <div class="opt-grid">
      ${opt("15", "بعد 15 دقيقة")}${opt("30", "بعد 30 دقيقة")}${opt("45", "بعد 45 دقيقة")}${opt("60", "بعد ساعة")}
      ${opt("surah", "عند نهاية السورة")}${opt("page", "عند نهاية الصفحة")}
    </div>
    ${cur ? `<div class="sheet-actions"><button onclick="setReciteTimer('')">إلغاء المؤقت</button></div>` : ""}`);
}
function setReciteTimer(m){
  clearTimeout(reciteTimer.handle);
  reciteTimer.mode = ""; reciteTimer.until = 0;
  if (m === "surah" || m === "page") reciteTimer.mode = m;
  else if (m) {
    reciteTimer.mode = "time"; reciteTimer.until = Date.now() + (+m) * 60000;
    // ننتظر نهاية الآية الجارية ثم نتوقف
    reciteTimer.handle = setTimeout(() => { reciteTimer.expired = true; }, (+m) * 60000);
  }
  reciteTimer.expired = false;
  document.getElementById("raTimer")?.classList.toggle("on", !!reciteTimer.mode);
  closeSheet();
  if (typeof showToast === "function") showToast(m ? "⏲ تم ضبط المؤقت" : "أُلغي المؤقت");
}
function timerStopsAfter(s, a, nx){
  if (!reciteTimer.mode) return false;
  if (reciteTimer.mode === "time") return !!reciteTimer.expired;
  if (reciteTimer.mode === "surah") return !nx || nx[0] !== s;
  if (reciteTimer.mode === "page") return !nx || recite.index[nx[0] * 1000 + nx[1]] !== recite.index[s * 1000 + a];
  if (reciteTimer.mode === "upto") return s * 1000 + a === reciteTimer.stopKey || !nx;
  return false;
}
function clearReciteTimer(){
  clearTimeout(reciteTimer.handle);
  reciteTimer.mode = ""; reciteTimer.expired = false; reciteTimer.loops = 0; reciteTimer.list = null; reciteTimer.each = 1; reciteTimer.eachDone = 1;
  document.getElementById("raTimer")?.classList.remove("on");
}

/* =========================================================
   🔁 التكرار والحفظ
   ========================================================= */
const reciteRange = { on:false, s:0, from:0, to:0, times:3, each:1, loop:1, eachDone:1 };
function openRepeatSheet(S, F, T){
  const s = S || recite.s || surahOfPage(mushafPage) && quranSurahs.indexOf(surahOfPage(mushafPage)) + 1;
  const a = F || recite.a || 1;
  const max = (recite.counts && recite.counts[s]) || 286;
  const to = T || Math.min(max, a + 4);
  const pick = !!F;
  const sel = (id, from, toN, val) => `<select id="${id}">${Array.from({ length: toN - from + 1 }, (_, i) => from + i).map(n => `<option value="${n}" ${n === val ? "selected" : ""}>${n}</option>`).join("")}</select>`;
  openSheet("🔁 التكرار والحفظ", `
    <div class="opt-grid one">
      <button class="opt ${recite.repeat ? "on" : ""}" onclick="toggleReciteRepeat(); closeSheet();">${recite.repeat ? "✓ " : ""}تكرار الآية الحالية باستمرار</button>
    </div>
    <h4 class="rp-h">تكرار مقطع للحفظ · سورة ${quranSurahs[s - 1].n}</h4>
    <div class="rp-grid">
      <label>من الآية ${sel("rpFrom", 1, max, !pick && reciteRange.on && reciteRange.s === s ? reciteRange.from : a)}</label>
      <label>إلى الآية ${sel("rpTo", 1, max, !pick && reciteRange.on && reciteRange.s === s ? reciteRange.to : to)}</label>
      <label>تكرار المقطع ${sel("rpTimes", 1, 20, reciteRange.times)} مرات</label>
      <label>تكرار كل آية ${sel("rpEach", 1, 10, reciteRange.each)} مرات</label>
    </div>
    <div class="sheet-actions">
      <button class="primary" onclick="startReciteRange(${s})">▶ ابدأ التكرار</button>
      ${reciteRange.on ? `<button onclick="stopReciteRange()">إلغاء تكرار المقطع</button>` : ""}
    </div>`);
}
async function startReciteRange(s){
  unlockReciteAudio();
  let from = +document.getElementById("rpFrom").value, to = +document.getElementById("rpTo").value;
  if (to < from) [from, to] = [to, from];
  Object.assign(reciteRange, { on:true, s, from, to, times:+document.getElementById("rpTimes").value, each:+document.getElementById("rpEach").value, loop:1, eachDone:1 });
  recite.repeat = false;
  closeSheet();

  if (!recite.active) {
    try { await loadAyatData(); } catch (e) { return; }
    buildAyatIndex(); recite.active = true;
  }
  playAyah(s, from, true);
  updateReciteUI();
}
function stopReciteRange(){
  reciteRange.on = false;
  closeSheet(); updateReciteUI();
  if (typeof showToast === "function") showToast("أُلغي تكرار المقطع");
}
/* يُستدعى عند نهاية الآية: يعيد [سورة، آية] التالية أو null للتوقف، أو undefined إن لم يكن التكرار مفعّلًا */
function rangeNext(){
  if (!reciteRange.on || recite.s !== reciteRange.s || recite.a < reciteRange.from || recite.a > reciteRange.to) return undefined;
  if (reciteRange.eachDone < reciteRange.each) { reciteRange.eachDone++; return [recite.s, recite.a, true]; }
  reciteRange.eachDone = 1;
  if (recite.a < reciteRange.to) return [recite.s, recite.a + 1];
  if (reciteRange.loop < reciteRange.times) { reciteRange.loop++; return [recite.s, reciteRange.from]; }
  reciteRange.on = false;
  return null;
}

/* =========================================================
   📅 الختمة والورد اليومي
   ========================================================= */
function todayKey(d = new Date()){ return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function daysBetween(a, b){ return Math.round((new Date(b + "T12:00") - new Date(a + "T12:00")) / 86400000); }
function getKhatma(){ return lsJSON("khatma", null, v => isObj(v) && v.days > 0 && typeof v.reached === "number" && typeof v.start === "string"); }
function saveKhatma(k){ if (k) localStorage.setItem("khatma", JSON.stringify(k)); else localStorage.removeItem("khatma"); }

/* سجل أيام إنجاز الورد لكل خطة (لتقويم الشهر). الخطط القديمة: يبدأ السجل من آخر يوم معروف */
function planLog(o, key, field){
  field = field || "log";
  if (!Array.isArray(o[field])) o[field] = field === "log" && o.last ? [o.last] : [];
  if (!o[field].includes(key)) o[field].push(key);
  o[field] = o[field].slice(-400);
}
/* صفحة متابعة الختمة: إن أغلق القارئ المصحف على آخر صفحة فتحها في الختمة، نعيده إليها نفسها (لا إلى التي بعدها) */
function khatmaResumePage(k){
  if (k.reached > 0 && localStorage.getItem("mushafLastPage") && getMushafLast() === k.reached) return k.reached;
  return Math.min(MUSHAF_PAGES, k.reached + 1);
}
function khatmaStatus(k){
  const day = Math.min(k.days, daysBetween(k.start, todayKey()) + 1);   // اليوم الحالي من الخطة
  const base = Math.max(0, Math.min(MUSHAF_PAGES - 1, (k.from || 1) - 1));   // ما قبل صفحة البداية محسوب مقروءًا
  const span = MUSHAF_PAGES - base;
  const targetEnd = Math.min(MUSHAF_PAGES, base + Math.ceil(span * day / k.days));
  const prevEnd = Math.min(MUSHAF_PAGES, base + Math.ceil(span * (day - 1) / k.days));
  const daysLeft = Math.max(0, k.days - day);   // أيام بعد اليوم
  const end = new Date(k.start + "T12:00"); end.setDate(end.getDate() + k.days - 1);
  return { day, targetEnd, prevEnd, from: k.reached + 1, daysLeft, end, done: k.reached >= MUSHAF_PAGES, pct: Math.round(k.reached / MUSHAF_PAGES * 100) };
}
/* إعادة توزيع الصفحات الباقية على الأيام الباقية (بنفس تاريخ الختم)، فيزول ما تراكم من الأيام السابقة */
function khatmaReplan(){
  const k = getKhatma(); if (!k) return;
  const st = khatmaStatus(k);
  const left = st.daysLeft + 1;
  saveKhatma({ ...k, days: left, start: todayKey(), from: k.reached + 1 });
  renderKhatmaCard();
  if (typeof showToast === "function") showToast("وُزّعت الصفحات الباقية على " + left + " يومًا، وموعد الختم كما هو");
}

function renderKhatmaCard(){
  setTimeout(updateQuranTiles, 0);
  const box = document.getElementById("khatmaCard");
  if (!box) return;
  const k = getKhatma();
  if (!k) {
    box.innerHTML = `<div class="kh-empty"><b>📅 الختمة والورد اليومي</b><span>حدّد مدة ختمتك، وسيعرض لك التطبيق ورد كل يوم ويحسب تقدّمك.</span>
      <button onclick="openKhatmaSetup()">ابدأ ختمة</button></div>`;
    return;
  }
  const st = khatmaStatus(k);
  if (st.done) {
    box.innerHTML = `<div class="kh-done"><b>🎉 أتممت الختمة، تقبّل الله منك</b>
      <span>«اللهم ارحمني بالقرآن واجعله لي إمامًا ونورًا وهدىً ورحمة»</span>
      <button onclick="openKhatmaSetup()">ابدأ ختمة جديدة</button></div>`;
    return;
  }
  const remainToday = Math.max(0, st.targetEnd - k.reached);
  const ahead = k.reached - st.targetEnd, EN = currentLang() === "en";
  // الإنجليزية: نص الترجمة كما هو (قواعدها بالأرقام الغربية)؛ العربية: أرقام عربية وتمييز صحيح
  const state = remainToday === 0
    ? (ahead > 0 ? (EN ? `✅ أنهيت ورد اليوم، وأنت متقدّم ${ahead} صفحة` : `✅ أنهيت ورد اليوم، وأنت متقدّم ${arPages(ahead, "صفحتين")}`) : "✅ أنهيت ورد اليوم")
    : (k.reached < st.prevEnd ? (EN ? `⚠️ عليك ${st.prevEnd - k.reached} صفحة من الأيام السابقة` : `⚠️ عليك ${arPages(st.prevEnd - k.reached)} من الأيام السابقة`)
      : (EN ? `ورد اليوم: ${remainToday} صفحة` : `ورد اليوم: ${arPages(remainToday)}`));
  const behind = k.reached < st.prevEnd && st.daysLeft > 0;
  const endTxt = st.end.toLocaleDateString(EN ? "en-GB" : "ar-SA-u-ca-gregory", { weekday: "long", day: "numeric", month: "long" });
  const rp = khatmaResumePage(k), re = Math.max(st.targetEnd, rp);
  box.innerHTML = `
    <div class="kh-top"><b>${EN ? `📅 ختمة في ${k.days} يومًا` : `📅 ختمة في ${arDays(k.days, "يومين")}`}</b><small>${EN ? `اليوم ${st.day} من ${k.days}` : `اليوم ${numL(st.day)} من ${numL(k.days)}`}</small></div>
    <div class="kh-bar"><span style="width:${st.pct}%"></span></div>
    <div class="kh-row"><span>${EN ? `قرأت حتى صفحة ${k.reached} من ${MUSHAF_PAGES} (${st.pct}٪)` : `قرأت حتى صفحة ${numL(k.reached)} من ${numL(MUSHAF_PAGES)} (${numL(st.pct)}٪)`}</span></div>
    <div class="kh-row"><span>${state}</span></div>
    ${behind ? `<div class="kh-row"><button type="button" class="kh-replan" onclick="khatmaReplan()">وزّع الباقي على الأيام الباقية</button></div>` : ""}
    <div class="kh-row kh-end">${EN ? `تختم بإذن الله: ${endTxt}${st.daysLeft ? ` · بقي ${st.daysLeft} يومًا` : " · اليوم آخر يوم"}`
      : `تختم بإذن الله: ${endTxt}${st.daysLeft ? ` · ${st.daysLeft === 1 ? "بقي يوم واحد" : st.daysLeft === 2 ? "بقي يومان" : "بقي " + arDays(st.daysLeft)}` : " · اليوم آخر يوم"}`}</div>
    <div class="kh-row kh-range">${EN ? `ورد اليوم: من صفحة ${rp} إلى صفحة ${re}` : `ورد اليوم: من صفحة ${numL(rp)} إلى صفحة ${numL(re)}`}</div>
    <div class="kh-actions">
      <button class="primary" onclick="openMushaf(${khatmaResumePage(k)})">📖 اقرأ وردك</button>
      <button onclick="openKhatmaEdit()">تعديل</button>
      <button onclick="openPlanCal('khatma')">📆 السجل</button>
    </div>`;
}

function openKhatmaSetup(){
  const EN = currentLang() === "en";
  const perDay = n => EN ? n + " صفحة يوميًا تقريبًا" : (n === 1 ? "صفحة واحدة" : n === 2 ? "صفحتان" : arPages(n)) + " يوميًا تقريبًا";
  const dayLbl = d => d === 30 ? (EN ? "شهر (30 يومًا)" : "شهر (٣٠ يومًا)") : d === 60 ? (EN ? "شهران (60 يومًا)" : "شهران (٦٠ يومًا)") : EN ? d + " أيام" : arDays(d);
  const opt = d => `<button class="opt" onclick="startKhatma(${d})">${dayLbl(d)}<small data-khd="${d}">${perDay(Math.ceil(MUSHAF_PAGES / d))}</small></button>`;
  openSheet("📅 ابدأ ختمة جديدة", `
    <p class="tf-range">اختر صفحة البداية ثم مدة الختمة. يتقدّم الحساب كلما قرأت الصفحات بالترتيب.</p>
    <div class="rp-grid"><label>البدء من صفحة <input type="number" id="khFrom" min="1" max="604" value="1" inputmode="numeric"></label></div>
    ${localStorage.getItem("mushafLastPage") && getMushafLast() > 1 ? `<button type="button" class="kh-from-last" onclick="document.getElementById('khFrom').value=${getMushafLast()}">من حيث وقفت: صفحة ${numL(getMushafLast())}</button>` : ""}
    <div class="opt-grid">${[3, 7, 10, 15, 20, 30, 60].map(opt).join("")}</div>
    <div class="rp-grid"><label>مدة أخرى بالأيام <input type="number" id="khDays" min="1" max="365" inputmode="numeric" placeholder="${EN ? "مثل 40" : "مثل ٤٠"}"></label></div>
    <div class="sheet-actions"><button class="primary" onclick="startKhatma(+document.getElementById('khDays').value)">ابدأ</button></div>`);
  // عدد الصفحات اليومية يتغيّر حسب صفحة البداية
  const fromEl = document.getElementById("khFrom");
  const upd = () => { const f = Math.max(1, Math.min(MUSHAF_PAGES, parseInt(fromEl.value, 10) || 1)), left = MUSHAF_PAGES - f + 1;
    document.querySelectorAll("[data-khd]").forEach(x => { x.textContent = tr(perDay(Math.ceil(left / +x.dataset.khd))); }); };
  if (fromEl) { fromEl.addEventListener("input", upd); document.querySelector(".kh-from-last")?.addEventListener("click", () => setTimeout(upd, 0)); }
}
function startKhatma(days){
  days = Math.round(days);
  if (!days || days < 1 || days > 365) { if (typeof showToast === "function") showToast("اكتب عدد أيام من 1 إلى 365"); return; }
  const from = Math.max(1, Math.min(MUSHAF_PAGES, parseInt(document.getElementById("khFrom")?.value, 10) || 1));
  saveKhatma({ days, start: todayKey(), reached: from - 1, from });
  closeSheet(); renderKhatmaCard();
  if (typeof showToast === "function") showToast(currentLang() === "en" ? "بدأت ختمة في " + days + " يومًا، وفقك الله" : "بدأت ختمة في " + arDays(days, "يومين") + "، وفقك الله");
}
function openKhatmaEdit(){
  const k = getKhatma(); if (!k) return;
  openSheet("تعديل الختمة", `
    <div class="rp-grid"><label>قرأت حتى صفحة <input type="number" id="khReached" min="0" max="604" value="${k.reached}" inputmode="numeric"></label></div>
    <div class="sheet-actions">
      <button class="primary" onclick="setKhatmaReached()">حفظ</button>
      <button onclick="confirmKhatmaReset()">إلغاء الختمة</button>
    </div>`);
}
function setKhatmaReached(){
  const k = getKhatma(); if (!k) return;
  k.reached = Math.max(0, Math.min(MUSHAF_PAGES, parseInt(document.getElementById("khReached").value, 10) || 0));
  if (k.reached >= khatmaStatus(k).targetEnd) planLog(k, todayKey());
  saveKhatma(k); closeSheet(); renderKhatmaCard();
}
function confirmKhatmaReset(){
  appConfirm("هل تريد إلغاء الختمة الحالية؟", "نعم، ألغِ الختمة", () => { saveKhatma(null); renderKhatmaCard(); closeSheet(); });
}
/* يُستدعى عند فتح أي صفحة: نحسب القراءة بالترتيب فقط (لا يُحسب القفز بعيدًا) */
function khatmaOnPage(p){
  const k = getKhatma(); if (!k || k.reached >= MUSHAF_PAGES) return;
  if (p > k.reached && p <= k.reached + 2) {
    k.reached = p;
    const st = khatmaStatus(k);
    if (k.reached >= st.targetEnd) planLog(k, todayKey());
    saveKhatma(k);
    if (p === st.targetEnd && typeof showToast === "function") showToast("✅ أتممت ورد اليوم، تقبّل الله منك");
    if (p === MUSHAF_PAGES && typeof showToast === "function") showToast("🎉 أتممت الختمة، تقبّل الله منك");
  }
}

/* =========================================================
   🔍 البحث في القرآن
   ========================================================= */
let quranText = null, quranTextNorm = null, qsTimer = null;
function normQuran(t){
  return String(t)
    .replace(/[ؐ-ًؚ-ٟۖ-ۭـ]/g, "")
    .replace(/وٰ(?=[ةه])/g, "")
    .replace(/[ٰٱآأإاء]/g, "")
    .replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/\s+/g, "");
}
async function loadQuranText(){
  if (quranText) return;
  if (!self.QURAN_TEXT) await loadScriptOnce("js/quran-text.js");
  quranText = self.QURAN_TEXT;
  quranTextNorm = quranText.map(x => normQuran(x[2]));
}
function scheduleQuranSearch(){
  clearTimeout(qsTimer);
  qsTimer = setTimeout(runQuranSearch, 250);
}
async function runQuranSearch(){
  const box = document.getElementById("mushafList");
  const info = document.getElementById("quranSearchInfo");
  const raw = (document.getElementById("quranSearch")?.value || "").trim();
  if (!box) return;
  if (normQuran(raw).length < 2) { box.innerHTML = ""; if (info) info.textContent = "اكتب كلمة أو أكثر (حرفان على الأقل)."; return; }
  if (!quranText) {
    if (info) info.textContent = "جارٍ تحميل نص القرآن…";
    try { await loadQuranText(); await loadAyatData(); buildAyatIndex(); }
    catch (e) { if (info) info.textContent = "تعذّر تحميل نص القرآن. تأكد من الاتصال."; return; }
  }
  const q = normQuran(raw);
  const hits = [];
  for (let i = 0; i < quranTextNorm.length; i++) if (quranTextNorm[i].includes(q)) hits.push(i);
  if (info) info.textContent = hits.length ? `عدد الآيات: ${hits.length} · النتائج من صفحات مصحف المدينة` : "لا توجد آيات بهذه الكلمة.";
  box.innerHTML = "";
  qsHits = hits; qsShown = 0;
  showMoreQuranHits();
}
/* النص المكتوب يُستخدم للبحث فقط؛ وتُعرض كل نتيجة مقطعًا من صفحة مصحف المدينة */
let qsHits = [], qsShown = 0;
function showMoreQuranHits(){
  const box = document.getElementById("mushafList");
  if (!box) return;
  box.querySelector(".qs-more")?.remove();
  const next = qsHits.slice(qsShown, qsShown + 20);
  qsShown += next.length;
  const frag = document.createElement("div");
  frag.innerHTML = next.map(i => {
    const [s, a] = quranText[i];
    const p = recite.index ? recite.index[s * 1000 + a] : null;
    return `<div class="qs-item qs-img">${mushafCrops([[s, a]], { noCaption: true })}
      <span class="qs-ref">سورة ${quranSurahs[s - 1].n} · الآية ${toArabicDigits(a)}${p ? " · صفحة " + toArabicDigits(p) : ""}</span></div>`;
  }).join("");
  while (frag.firstChild) box.appendChild(frag.firstChild);
  if (qsShown < qsHits.length) {
    const more = document.createElement("button");
    more.className = "qs-more";
    more.textContent = "عرض المزيد (" + toArabicDigits(qsHits.length - qsShown) + ")";
    more.onclick = showMoreQuranHits;
    box.appendChild(more);
  }
}
let flashAyah = null;
/* فتح الصفحة من صورة الورد: من نافذة التدبّر أو الحفظ يفتح المصحف بشريط ذلك الورد */
function cropOpen(el, s, a){
  if (el && el.closest) { if (el.closest(".tad-full")) pendingCtx = "tad"; else if (el.closest(".hifz-full")) pendingCtx = "hifz"; }
  openMushafAtAyah(s, a);
}
function openMushafAtAyah(s, a){
  const p = recite.index && recite.index[s * 1000 + a];
  if (!p) return;
  flashAyah = [s, a, p];
  openMushaf(p);
}

/* =========================================================
   📅 التقويم الهجري (أم القرى) والميلادي
   ========================================================= */
function getHijriOffset(){ return parseInt(localStorage.getItem("hijriOffset") || "0", 10) || 0; }
function setHijriOffset(v){ localStorage.setItem("hijriOffset", String(parseInt(v, 10) || 0)); renderCalendarToday(); try { renderOccasionBar(); } catch (e) {} }
function calLocale(){ return (typeof currentLang === "function" && currentLang() === "en") ? "en" : "ar"; }
/* أسماء الشهور مكتوبة هنا: متصفحات أندرويد لا تحمل دائمًا أسماء التقويم الهجري بالعربية */
const H_MONTHS_AR = ["محرم","صفر","ربيع الأول","ربيع الآخر","جمادى الأولى","جمادى الآخرة","رجب","شعبان","رمضان","شوال","ذو القعدة","ذو الحجة"];
const H_MONTHS_EN = ["Muharram","Safar","Rabi al-Awwal","Rabi al-Thani","Jumada al-Ula","Jumada al-Akhirah","Rajab","Shaban","Ramadan","Shawwal","Dhu al-Qadah","Dhu al-Hijjah"];
const G_MONTHS_AR = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
const G_MONTHS_EN = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const G_WD_AR = ["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
const G_WD_EN = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
/* التاريخ الهجري بالأرقام فقط (أم القرى) مع تعديل المستخدم */
function hijriNum(date){
  try {
    const d = new Date(date); d.setDate(d.getDate() + getHijriOffset());
    const o = {};
    new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { day:"numeric", month:"numeric", year:"numeric" })
      .formatToParts(d).forEach(p => o[p.type] = p.value);
    const r = { d: parseInt(o.day, 10), m: parseInt(o.month, 10), y: parseInt(o.year, 10) };
    return r.d && r.m && r.y ? r : null;
  } catch (e) { return null; }
}
function hijriParts(date){
  const n = hijriNum(date);
  if (!n) return { day: "", month: "", year: "", dayNum: 0, monthNum: 0 };
  const names = calLocale() === "en" ? H_MONTHS_EN : H_MONTHS_AR;
  return { day: n.d, month: names[n.m - 1] || "", year: n.y, dayNum: n.d, monthNum: n.m };
}
function hijriString(date){
  const p = hijriParts(date);
  if (!p.dayNum) return "";
  return calLocale() === "en" ? `${p.day} ${p.month} ${p.year} AH` : `${p.day} ${p.month} ${p.year} هـ`;
}
function gregString(date){
  const d = new Date(date), en = calLocale() === "en";
  return en ? `${G_WD_EN[d.getDay()]}, ${d.getDate()} ${G_MONTHS_EN[d.getMonth()]} ${d.getFullYear()}`
            : `${G_WD_AR[d.getDay()]}، ${d.getDate()} ${G_MONTHS_AR[d.getMonth()]} ${d.getFullYear()} م`;
}
function renderCalendarToday(){
  const h = document.getElementById("calHijri"), g = document.getElementById("calGreg");
  const now = new Date();
  if (h) h.textContent = hijriString(now);
  if (g) g.textContent = gregString(now);
  const sel = document.getElementById("hijriOffset"); if (sel) sel.value = String(getHijriOffset());
  const pm = document.getElementById("prayerMethod"); if (pm) pm.value = PRAYER_METHODS[localStorage.getItem("prayerMethod")] ? localStorage.getItem("prayerMethod") : "auto";
  const pj = document.getElementById("prayerAdjBtn"); if (pj) pj.textContent = prayerAdjLabel();
  const pa = document.getElementById("prayerAsr"); if (pa) pa.value = ["std", "hanafi"].indexOf(localStorage.getItem("prayerAsr")) >= 0 ? localStorage.getItem("prayerAsr") : "auto";
}
let calMonth = null;
function openCalendar(){
  const n = new Date(); calMonth = new Date(n.getFullYear(), n.getMonth(), 1);
  openSheet(calLocale() === "en" ? "📅 Calendar" : "📅 التقويم", '<div id="calBox"></div>');
  renderCalendarMonth();
}
function calShift(d){ calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + d, 1); renderCalendarMonth(); }
function renderCalendarMonth(){
  const box = document.getElementById("calBox"); if (!box) return;
  const en = calLocale() === "en";
  const y = calMonth.getFullYear(), m = calMonth.getMonth();
  const days = new Date(y, m + 1, 0).getDate();
  const first = new Date(y, m, 1).getDay();           // 0 = الأحد
  const gTitle = `${(en ? G_MONTHS_EN : G_MONTHS_AR)[m]} ${y}`;
  const h1 = hijriParts(new Date(y, m, 1)), h2 = hijriParts(new Date(y, m, days));
  const hTitle = !h1.dayNum ? "" : h1.month === h2.month ? `${h1.month} ${h1.year}` : `${h1.month} – ${h2.month} ${h2.year}`;
  const wd = en ? ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"] : ["أحد","اثنين","ثلاثاء","أربعاء","خميس","جمعة","سبت"];
  const today = new Date(); const isToday = d => d === today.getDate() && m === today.getMonth() && y === today.getFullYear();
  let cells = "";
  for (let i = 0; i < first; i++) cells += `<span class="cal-c empty"></span>`;
  for (let d = 1; d <= days; d++) {
    const hp = hijriParts(new Date(y, m, d));
    const newMonth = hp.dayNum === 1;
    const fri = new Date(y, m, d).getDay() === 5;
    cells += `<span class="cal-c ${isToday(d) ? "today" : ""} ${fri ? "fri" : ""}"><b>${d}</b><small class="${newMonth ? "hm" : ""}">${newMonth ? hp.month : hp.dayNum}</small></span>`;
  }
  box.innerHTML = `
    <div class="cal-nav">
      <button onclick="calShift(${en ? -1 : -1})" aria-label="${en ? "Previous month" : "الشهر السابق"}">${en ? "‹" : "›"}</button>
      <div class="cal-title"><b>${gTitle}</b><small>${hTitle}</small></div>
      <button onclick="calShift(1)" aria-label="${en ? "Next month" : "الشهر التالي"}">${en ? "›" : "‹"}</button>
    </div>
    <div class="cal-grid">${wd.map(w => `<span class="cal-w">${w}</span>`).join("")}${cells}</div>
    <p class="tf-src">${en ? "Large number: Gregorian day · small number: Hijri day (Umm al-Qura)" : "الرقم الكبير: اليوم الميلادي · الرقم الصغير: اليوم الهجري (تقويم أم القرى)"}${getHijriOffset() ? (en ? " · adjusted " : " · معدّل ") + (getHijriOffset() > 0 ? "+" : "") + getHijriOffset() : ""}</p>`;
}


/* 📘 زر التفسير في أعلى المصحف: يعرض آيات الصفحة لاختيار آية */
async function openPageTafsir(){
  try { await loadAyatData(); buildAyatIndex(); }
  catch (e) { if (typeof showToast === "function") showToast("تعذّر تحميل بيانات الآيات. تأكد من الاتصال."); return; }
  const list = MUSHAF_AYAT[mushafPage][2];
  if (list.length === 1) { openTafsir(list[0][0], list[0][1]); return; }
  const btns = list.map(([s, a]) =>
    `<button class="opt" onclick="openTafsir(${s},${a})">سورة ${quranSurahs[s - 1].n}<small>الآية ${a}</small></button>`).join("");
  openSheet("📘 تفسير السعدي · اختر الآية", `<p class="tf-range">آيات هذه الصفحة. ويمكنك أيضًا الضغط مطوّلًا على أي آية في الصفحة لفتح تفسيرها.</p><div class="opt-grid">${btns}</div>`);
}

/* =========================================================
   🌱 ختمة التدبّر: آية أو آيتان أو صفحة كل يوم
   ========================================================= */
function getTad(){ return lsJSON("tadabbur", null, v => isObj(v) && typeof v.unit === "string" && typeof v.pos === "number" && typeof v.start === "string"); }
function saveTad(t){ if (t) localStorage.setItem("tadabbur", JSON.stringify(t)); else localStorage.removeItem("tadabbur"); }
function tadN(t){ return t.unit === "ayat" ? clampN(t.n, 30) : t.unit === "ayah2" ? 2 : 1; }   // عدد الآيات (ayah/ayah2 من الإصدارات السابقة)
function ayatCountLabel(n){
  if (typeof currentLang === "function" && currentLang() === "en") return n === 1 ? "1 verse a day" : n + " verses a day";
  return n === 1 ? "آية كل يوم" : n === 2 ? "آيتان كل يوم" : n <= 10 ? toArabicDigits(n) + " آيات كل يوم" : toArabicDigits(n) + " آية كل يوم";
}
function tadUnitLabel(u, t){ return u === "page2" ? "وجهان كل يوم" : u === "page" ? "وجه كل يوم" : u === "half" ? "نصف وجه كل يوم" : ayatCountLabel(t ? tadN(t) : u === "ayah2" ? 2 : 1); }
function tadPageUnit(u){ return u === "page" || u === "page2"; }   // الموضع رقم صفحة؛ وإلا فرقم آية
const TAD_UNITS = [["half","نصف وجه كل يوم","تُختم في نحو 3 سنوات و4 أشهر"],["page","وجه كل يوم","تُختم في نحو سنة و8 أشهر"],["page2","وجهان كل يوم","تُختم في نحو 10 أشهر"]];
/* خيار «عدد آيات تحدده» مع المدة التقريبية */
function tadCountBlock(fn, n){
  return `<div class="ayat-n"><b>أو عدد آيات تحدده كل يوم</b>
    <div class="ayat-n-row"><input type="number" id="tadN" min="1" max="30" value="${n}" inputmode="numeric" aria-label="عدد الآيات"
      oninput="document.getElementById('tadNDur').textContent=khatmDur(Math.ceil(TOTAL_AYAT/clampN(this.value,30)))">
      <button class="primary" onclick="${fn}('ayat')">اعتمد</button></div>
    <small id="tadNDur">${khatmDur(Math.ceil(TOTAL_AYAT / n))}</small></div>`;
}
const TOTAL_AYAT = 6236;

/* الورد الحالي: [{s,a,i}] للآيات، أو رقم صفحة */
function tadPortion(t){
  if (t.unit === "page") return { page: t.pos, pages: [t.pos] };
  if (t.unit === "page2") return { page: t.pos, pages: t.pos < MUSHAF_PAGES ? [t.pos, t.pos + 1] : [t.pos] };
  const out = [];
  if (t.unit === "half") {   // آيات نصف الوجه: من الصفحة نفسها والنصف نفسه
    buildAyatIndex(); hifzPrep();
    const [s0, a0] = HZA[t.pos]; const pg = ayahPage(s0, a0), hf = ayahHalf(s0, a0);
    for (let i = t.pos; i < TOTAL_AYAT; i++) {
      const [s, a] = HZA[i];
      if (i > t.pos && (ayahPage(s, a) !== pg || ayahHalf(s, a) !== hf)) break;
      out.push(i);
    }
    return { idx: out };
  }
  const n = tadN(t);   // لا يتجاوز نهاية السورة
  buildAyatIndex(); hifzPrep();
  const s0 = HZA[Math.min(t.pos, TOTAL_AYAT - 1)][0];
  for (let k = 0; k < n && t.pos + k < TOTAL_AYAT && HZA[t.pos + k][0] === s0; k++) out.push(t.pos + k);
  return { idx: out };
}
function tadStep(t){ return t.unit === "page" ? 1 : t.unit === "page2" ? 2 : Math.max(1, tadPortion(t).idx.length); }
/* ===== ✍ تدبّرك في كل آية (اختياري) + حفظ موضعك في ورد التدبّر ===== */
let HZA_POS = null;
function ayahGI(s, a){
  try { hifzPrep(); } catch (e) {}
  if (!HZA) return -1;
  if (!HZA_POS || HZA_POS.n !== HZA.length) { HZA_POS = { n: HZA.length, m: new Map() }; HZA.forEach(([x, y], i) => HZA_POS.m.set(x * 1000 + y, i)); }
  const i = HZA_POS.m.get(s * 1000 + a); return i === undefined ? -1 : i;
}
function ayahTadGet(s, a){ const i = ayahGI(s, a); return i < 0 ? "" : (lsJSON("tadNotes", {}, isObj)["v" + i] || ""); }
/* خيار داخل خانة الكتابة: إظهار نص الآية مع تدبّرك في الدفتر */
function ayahTadShowGet(s, a){ const i = ayahGI(s, a); return i >= 0 && !!lsJSON("tadNotesAyah", {}, isObj)["v" + i]; }
function setAyahTadShow(s, a, on){
  const i = ayahGI(s, a); if (i < 0) return;
  const m = lsJSON("tadNotesAyah", {}, isObj);
  if (on) m["v" + i] = 1; else delete m["v" + i];
  localStorage.setItem("tadNotesAyah", JSON.stringify(m));
}
function tdGrow(el){ if (!el) return; el.style.height = "auto"; el.style.height = Math.min(el.scrollHeight + 2, Math.round(window.innerHeight * 0.45)) + "px"; }
function saveAyahTad(s, a, v){
  const i = ayahGI(s, a); if (i < 0) return;
  const k = "v" + i;
  const all = lsJSON("tadNotes", {}, isObj), meta = lsJSON("tadNotesDate", {}, isObj);
  if (String(v).trim()) { all[k] = v; meta[k] = todayKey(); } else { delete all[k]; delete meta[k]; }
  localStorage.setItem("tadNotes", JSON.stringify(all)); localStorage.setItem("tadNotesDate", JSON.stringify(meta));
}
/* آيات ورد التدبّر بالترتيب العام */
function tadWirdAyat(t){
  const P = tadPortion(t);
  if (!P.page) return P.idx.slice();
  const out = [];
  (P.pages || [P.page]).forEach(pg => (MUSHAF_AYAT[pg] ? MUSHAF_AYAT[pg][2] : []).forEach(([x, y]) => { const i = ayahGI(x, y); if (i >= 0 && out.indexOf(i) < 0) out.push(i); }));
  return out;
}
/* موضعك في ورد اليوم: آخر آية فتحت تفسيرها وآخر صفحة كنت فيها */
function tadResume(t){ t = t || getTad(); return t && t.resume && t.resume.k === tadKey(t) ? t.resume : null; }
function tadResumeSet(part){
  const t = getTad(); if (!t) return;
  const r = tadResume(t) || { k: tadKey(t) };
  if (part.gi !== undefined) part.d = todayKey();
  Object.assign(r, part); t.resume = r; saveTad(t);
  if (part.gi !== undefined) { try { const rd = document.getElementById("mushafReader"); if (rd && !rd.classList.contains("hidden")) updateTadBar(mushafPage); } catch (e) {} }
}
/* «تدبّرت ٣ من ٨ آيات · تابع من الآية ٤» */
function tadProgress(t){
  try {
    const r = tadResume(t); if (!r || r.gi === undefined) return null;
    const list = tadWirdAyat(t), pos = list.indexOf(r.gi); if (pos < 0) return null;
    const nx = list[pos + 1];
    return { done: pos + 1, total: list.length, next: nx === undefined ? null : HZA[nx] };
  } catch (e) { return null; }
}
function tadProgressText(t){
  const g = tadProgress(t); if (!g) return "";
  const EN = currentLang() === "en", r = tadResume(t), list = tadWirdAyat(t);
  const [fs, fa] = HZA[list[0]], [ls, la] = HZA[r.gi];
  const sn = x => EN ? (typeof surahListEn === "function" ? surahListEn(quranSurahs[x - 1].n) : quranSurahs[x - 1].n) : quranSurahs[x - 1].n;
  const N = x => EN ? String(x) : numL(x);
  const range = fs === ls
    ? (EN ? "Surah " + sn(fs) + " " + fa + (la !== fa ? "–" + la : "") : "سورة " + sn(fs) + " " + N(fa) + (la !== fa ? "–" + N(la) : ""))
    : (EN ? "from " + sn(fs) + " " + fa + " to " + sn(ls) + " " + la : "من " + sn(fs) + " " + N(fa) + " إلى " + sn(ls) + " " + N(la));
  const when = r.d === todayKey() ? (EN ? "Reflected today" : "تدبّرت اليوم") : (EN ? "Reflected earlier" : "تدبّرت سابقًا");
  const cnt = EN ? `(${g.done} of ${g.total} verses)` : `(${N(g.done)} من ${N(g.total)} ${g.total > 10 ? "آية" : "آيات"})`;
  return when + ": " + range + " " + cnt;
}
function tadContinueLabel(t){
  const g = tadProgress(t); if (!g || !g.next) return "";
  return currentLang() === "en" ? "Continue from verse " + g.next[1] : "تابع من الآية " + numL(g.next[1]);
}
function openWirdTadNote(){
  const t = getTad(); if (!t) return;
  const EN = currentLang() === "en", TL = (x, y) => EN ? y : x;
  const note = lsJSON("tadNotes", {}, isObj)[tadKey(t)] || "";
  openSheet(TL("تدبّرك في هذا الورد", "Your reflection on this portion"),
    `<div class="tad-full"><textarea id="tadNote" class="td-note" rows="6" placeholder="${TL("فائدة أو معنى وقفت عنده، يُحفظ في جهازك", "A lesson or meaning you paused at — saved on your device")}" oninput="saveTadNote(this.value)">${escHtml(note)}</textarea>
     <div class="sheet-actions"><button class="primary" onclick="closeSheet()">${TL("تم", "Done")}</button></div></div>`);
  setTimeout(() => document.getElementById("tadNote")?.focus(), 80);
}
function tadKey(t){ return tadPageUnit(t.unit) ? "p" + t.pos : "a" + t.pos; }

async function renderTadabburCard(){
  setTimeout(updateQuranTiles, 0);
  const box = document.getElementById("tadabburCard");
  if (!box) return;
  const t = getTad();
  if (!t) {
    box.innerHTML = `<div class="kh-empty"><b>🌱 ختمة التدبّر</b><span>وِرد كل يوم تقرؤه بتمهّل مع تفسيره، ولك أن تكتب ما تدبّرته.</span>
      <button onclick="openTadSetup()">ابدأ ختمة تدبّر</button>${tadNoteCount() ? `<button class="kh-sub" onclick="openTadBook()">📓 دفتر التدبّر (${numL(tadNoteCount())})</button>` : ""}</div>`;
    return;
  }
  const finished = tadPageUnit(t.unit) ? t.pos > MUSHAF_PAGES : t.pos >= TOTAL_AYAT;
  if (finished) {
    box.innerHTML = `<div class="kh-done"><b>🎉 أتممت ختمة التدبّر، تقبّل الله منك</b>
      <span>«كتابٌ أنزلناه إليك مباركٌ ليدّبّروا آياته وليتذكّر أولو الألباب»</span>
      <button onclick="openTadSetup()">ابدأ ختمة تدبّر جديدة</button>${tadNoteCount() ? `<button class="kh-sub" onclick="openTadBook()">📓 دفتر التدبّر (${numL(tadNoteCount())})</button>` : ""}</div>`;
    return;
  }
  const doneToday = t.last === todayKey();
  const total = tadPageUnit(t.unit) ? MUSHAF_PAGES : TOTAL_AYAT;
  const doneCount = tadPageUnit(t.unit) ? t.pos - 1 : t.pos;
  const pct = Math.floor(doneCount / total * 1000) / 10;
  if (typeof MUSHAF_AYAT === "undefined") {
    box.innerHTML = `<div class="kh-top"><b>🌱 ختمة التدبّر</b></div><p class="tf-loading">جارٍ تحميل المصحف…</p>`;
    try { await loadAyatData(); } catch (e) { box.innerHTML = `<div class="kh-top"><b>🌱 ختمة التدبّر</b></div><p class="tf-loading">تعذّر تحميل بيانات المصحف. تأكد من الاتصال.</p>`; return; }
  }
  buildAyatIndex(); hifzPrep();
  const P = tadPortion(t);
  let body;
  if (P.page) {
    body = P.pages.map(pg => mushafCrops([MUSHAF_AYAT[pg][2][0]], { whole: true, noCaption: true })
         + `<small class="hz-pg">صفحة ${toArabicDigits(pg)} · سورة ${surahOfPage(pg).n}</small>`).join("");
  } else {
    const list = P.idx.map(i => HZA[i]);
    body = mushafCrops(list, { noCaption: true })
         + `<small class="hz-pg">${list.map(([s, a]) => "سورة " + quranSurahs[s - 1].n + " · الآية " + toArabicDigits(a)).join(" — ")} · اضغط لفتح الصفحة</small>`;
  }
  const note = lsJSON("tadNotes", {}, isObj)[tadKey(t)] || "";
  const where = P.page ? (P.pages.length > 1 ? "صفحة " + toArabicDigits(P.pages[0]) + "–" + toArabicDigits(P.pages[1]) : "صفحة " + toArabicDigits(P.page)) + " · سورة " + surahOfPage(P.page).n
    : (() => { const f = HZA[P.idx[0]], l = HZA[P.idx[P.idx.length - 1]];
        return f[0] === l[0] ? "سورة " + quranSurahs[f[0] - 1].n + " " + toArabicDigits(f[1]) + (l[1] !== f[1] ? "–" + toArabicDigits(l[1]) : "")
          : "سورة " + quranSurahs[f[0] - 1].n + " " + toArabicDigits(f[1]) + " وسورة " + quranSurahs[l[0] - 1].n + " " + toArabicDigits(l[1]); })();
  box.innerHTML = `
    <div class="kh-top"><b>🌱 ختمة التدبّر · ${tadUnitLabel(t.unit, t)}</b><small>${t.days ? (currentLang() === "en" ? t.days + " يوم" : arDays(t.days, "يومان")) + (t.streak > 1 ? " · 📆 " + numL(t.streak) + " متتالية" : "") : ""}</small></div>
    <div class="kh-bar"><span style="width:${pct}%"></span></div>
    <div class="kh-row"><span>أنجزت ${numL(pct)}٪ من القرآن</span></div>
    <div class="kh-row kh-range">${doneToday ? "✅ تدبّرت ورد اليوم · التالي: " : "ورد اليوم: "}${where}</div>
    ${!doneToday && tadProgressText(t) ? `<div class="kh-row td-resume">${tadProgressText(t)}</div>` : ""}
    <div class="kh-actions tad-acts">
      <button class="primary" onclick="openTadToday()">🌱 ${!doneToday && tadContinueLabel(t) ? tadContinueLabel(t) : "افتح ورد التدبّر"}</button>
      <button onclick="openTadBook()">📓 الدفتر${tadNoteCount() ? " (" + numL(tadNoteCount()) + ")" : ""}</button>
      <button onclick="openPlanCal('tad')">📆 السجل</button>
      <button onclick="openTadEdit()">تعديل</button>
    </div>
`;
  /* نافذة الورد مبسّطة: أين الورد، ثم زر واحد واضح للقراءة، ثم أدوات مساعدة، ثم «تدبّرت» */
  const nc = tadNoteCount();
  const EN = currentLang() === "en", TL = (x, y) => EN ? y : x;
  const whereL = EN ? where.replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)) : where;
  tadFullHtml = `
    <div class="td-head">
      <small>${doneToday ? TL("تدبّرت ورد اليوم، أحسن الله إليك · هذا ورد الغد إن أحببت أن تتقدّم", "Today's portion is done · here is tomorrow's, if you'd like to go ahead") : TL("ورد اليوم", "Today's portion")}</small>
      <b>${whereL}</b>
    </div>
    <div class="kh-bar"><span style="width:${pct}%"></span></div>
    <div class="kh-row kh-range">${TL("أنجزت " + numL(pct) + "٪ من القرآن", pct + "% of the Quran done")}</div>
    ${tadProgressText(t) ? `<div class="td-resume">${tadProgressText(t)}</div>` : ""}
    <button class="td-main" onclick="tadOpenMushaf()">📖 ${tadProgress(t) && tadProgress(t).next ? TL("تابع قراءة الورد", "Continue the portion") : TL("اقرأ الورد في المصحف", "Read the portion in the Mushaf")}</button>
    <div class="td-tools">
      <button onclick="tadTafsir()">📘 ${TL("التفسير", "Tafsir")}</button>
      <button onclick="tadListen()">🎧 ${TL("استمع", "Listen")}</button>
    </div>
    <details class="td-note-box"${note ? " open" : ""}>
      <summary>✍️ ${TL("تدبّرك في هذا الورد", "Your reflection on this portion")} <small>${TL("(اختياري)", "(optional)")}</small></summary>
      <textarea id="tadNote" class="td-note" rows="3" placeholder="${TL("فائدة أو معنى وقفت عنده في هذا الورد، يُحفظ في جهازك", "A lesson or meaning you paused at — saved on your device")}" oninput="saveTadNote(this.value)">${escHtml(note)}</textarea>
      ${nc ? `<button class="td-link" onclick="openTadBook()">${TL("دفتر التدبّر", "Contemplation notebook")} (${numL(nc)})</button>` : ""}
    </details>
    <div class="kh-actions">
      <button class="primary" onclick="tadDone()">${TL("تدبّرت هذا الورد ✓", "I've reflected on this ✓")}</button>
    </div>`;
  if (tadSheetOpen()) openTadToday();
}
var tadFullHtml = "";
function tadSheetOpen(){ const sh = document.getElementById("sheet"); return sh && !sh.classList.contains("hidden") && document.getElementById("sheetBody")?.querySelector(".tad-full"); }
function openTadToday(){
  // يفتح صفحة الورد في المصحف مباشرة (أو موضعك إن توقفت)، وأدوات الورد في الشريط أسفل المصحف
  tadOpenMushaf();
}
function saveTadNote(v){
  const t = getTad(); if (!t) return;
  const all = lsJSON("tadNotes", {}, isObj);
  if (v.trim()) all[tadKey(t)] = v; else delete all[tadKey(t)];
  localStorage.setItem("tadNotes", JSON.stringify(all));
  const meta = lsJSON("tadNotesDate", {}, isObj);
  if (v.trim()) meta[tadKey(t)] = todayKey(); else delete meta[tadKey(t)];
  localStorage.setItem("tadNotesDate", JSON.stringify(meta));
}
/* 📓 دفتر التدبّر: كل ما كتبه المستخدم في ختمة التدبّر، مرتبًا بترتيب المصحف، مع البحث والفتح والمشاركة */
function tadNoteCount(){ return Object.values(lsJSON("tadNotes", {}, isObj)).filter(v => typeof v === "string" && v.trim()).length; }
function tadNoteWhere(key){
  // p<الصفحة> أو a<رقم أول آية في الترتيب العام>
  const n = parseInt(key.slice(1), 10);
  if (key[0] === "p" && n >= 1 && n <= MUSHAF_PAGES) {
    const sp = surahOfPage(n);
    return { order: n * 10000, label: currentLang() === "en" ? "Page " + n + " · " + (typeof surahEnName === "function" ? surahEnName(sp.n) : sp.n) : "صفحة " + toArabicDigits(n) + " · سورة " + sp.n, page: n, surah: sp.n, short: currentLang() === "en" ? "Page " + n + " (whole portion)" : "صفحة " + toArabicDigits(n) + " (الورد كاملًا)" };
  }
  if ((key[0] === "a" || key[0] === "v") && typeof HZA !== "undefined" && HZA && HZA[n]) {
    const [s, a] = HZA[n];
    const pg = recite.index ? recite.index[s * 1000 + a] : 0;
    return { order: (pg || 0) * 10000 + n % 10000, label: "سورة " + quranSurahs[s - 1].n + " · الآية " + toArabicDigits(a), s, a, surah: quranSurahs[s - 1].n,
      short: currentLang() === "en" ? (key[0] === "a" ? "From verse " : "Verse ") + a + (pg ? " · Page " + pg : "")
        : (key[0] === "a" ? "من الآية " : "الآية ") + toArabicDigits(a) + (pg ? " · صفحة " + toArabicDigits(pg) : "") };
  }
  return null;
}
async function openTadBook(view){
  try { await loadAyatData(); buildAyatIndex(); hifzPrep(); } catch (e) {}
  try { if (!self.QURAN_TEXT) await loadScriptOnce("js/quran-text.js"); } catch (e) {}
  openSheet("📓 دفتر التدبّر", `<div class="tad-book">
    <div id="tbMain"><input type="search" id="tbSearch" class="tb-search" placeholder="🔍 ابحث في ما كتبته أو باسم السورة" oninput="renderTadBook()" autocomplete="off">
    ${tadNoteCount() ? `<div class="tb-export"><button onclick="tadBookShareAll()">📤 مشاركة الكل</button><button onclick="tadBookSaveFile()">💾 حفظ في ملف</button></div>` : ""}
    <div id="tbList"></div></div><div id="tbDetail" hidden></div></div>`);
  renderTadBook();
  if (view && tbOrder.indexOf(view) >= 0) tadBookView(view);
}
/* نص الآية (من مصدر التطبيق دون تعديل) لتدبّرٍ اختار صاحبه إظهارها */
let QT_MAP = null;
function quranAyahText(s, a){
  if (!self.QURAN_TEXT) return "";
  if (!QT_MAP) { QT_MAP = new Map(); self.QURAN_TEXT.forEach(x => QT_MAP.set(x[0] * 1000 + x[1], x[2])); }
  return QT_MAP.get(s * 1000 + a) || "";
}
function tadNoteAyahText(k){
  if (k[0] !== "v" || !lsJSON("tadNotesAyah", {}, isObj)[k]) return "";
  const n = parseInt(k.slice(1), 10); if (!HZA || !HZA[n]) return "";
  return quranAyahText(HZA[n][0], HZA[n][1]);
}
let tbOrder = [], tbListScroll = 0;
function renderTadBook(){
  const box = document.getElementById("tbList"); if (!box) return;
  const notes = lsJSON("tadNotes", {}, isObj), dates = lsJSON("tadNotesDate", {}, isObj);
  const q = (document.getElementById("tbSearch")?.value || "").trim();
  const norm = t => String(t).replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
  let items = Object.entries(notes).filter(([k, v]) => typeof v === "string" && v.trim())
    .map(([k, v]) => ({ k, v, w: tadNoteWhere(k), d: dates[k] || "" })).filter(x => x.w);
  const total = items.length;
  if (q) { const nq = norm(q); items = items.filter(x => norm(x.v + " " + x.w.label).includes(nq)); }
  items.sort((a, b) => a.w.order - b.w.order);
  tbOrder = items.map(x => x.k);
  if (!total) { box.innerHTML = `<p class="tb-empty">لم تكتب شيئًا بعد. اكتب ما تدبّرته من نافذة ورد التدبّر، وسيظهر هنا.</p>`; return; }
  // مجمّعة تحت عنوان السورة، وكل تدبّر مختصر في سطرين؛ الضغط عليه يفتحه كاملًا
  let html = "", lastS = "";
  items.forEach(x => {
    if (x.w.surah !== lastS) { lastS = x.w.surah; html += `<h4 class="tb-sura">سورة ${escHtml(lastS)}</h4>`; }
    html += `<button type="button" class="tb-item tb-row" onclick="tadBookView('${x.k}')">
      <span class="tb-h"><b>${x.w.short}</b>${x.d ? `<small>${toArabicDigits(x.d.split("-").reverse().join("/"))}</small>` : ""}</span>
      <span class="tb-prev" dir="auto">${escHtml(x.v.trim())}</span></button>`;
  });
  box.innerHTML = `<p class="tb-count">${q ? toArabicDigits(items.length) + " من " + toArabicDigits(total) : (total === 1 ? "تدبّر واحد" : total === 2 ? "تدبّران" : toArabicDigits(total) + (total <= 10 ? " تدبّرات" : " تدبّرًا"))}</p>`
    + (items.length ? html : `<p class="tb-empty">لا توجد نتائج مطابقة</p>`);
}
/* صفحة التدبّر الواحد: الآية (إن اختار إظهارها) ثم التدبّر كاملًا، مع رجوع وسابق/تالٍ */
function tadBookView(k){
  const v = lsJSON("tadNotes", {}, isObj)[k], w = tadNoteWhere(k);
  const list = document.getElementById("tbMain"), det = document.getElementById("tbDetail");
  if (!v || !w || !list || !det) return;
  const body = document.getElementById("sheetBody");
  if (!list.hidden) tbListScroll = body ? body.scrollTop : 0;
  const d = lsJSON("tadNotesDate", {}, isObj)[k] || "", ay = tadNoteAyahText(k);
  const i = tbOrder.indexOf(k), prev = i > 0 ? tbOrder[i - 1] : "", next = i >= 0 && i < tbOrder.length - 1 ? tbOrder[i + 1] : "";
  det.innerHTML = `<button type="button" class="tb-back" onclick="tadBookBack()">${icon("chevron-down")}<span>رجوع</span></button>
    <div class="tb-item tb-full">
      <div class="tb-h"><b>${w.label}</b>${d ? `<small>${toArabicDigits(d.split("-").reverse().join("/"))}</small>` : ""}</div>
      ${ay ? `<div class="tb-ayah" dir="rtl" lang="ar">﴿${escHtml(ay)}﴾</div>` : ""}
      <div class="tb-note" dir="auto">${escHtml(v.trim()).replace(/\n/g, "<br>")}</div>
      <div class="tb-act">
        <button onclick="tadBookOpen('${k}')">📖 المصحف</button>
        <button onclick="tadBookShare('${k}')">📤 مشاركة</button>
        <button onclick="tadBookEdit('${k}')">✏️ تعديل</button>
        <button onclick="tadBookDelete('${k}')">🗑️ حذف</button>
      </div></div>
    <div class="tb-nav"><button ${prev ? `onclick="tadBookView('${prev}')"` : "disabled"}>السابق</button><button ${next ? `onclick="tadBookView('${next}')"` : "disabled"}>التالي</button></div>`;
  list.hidden = true; det.hidden = false;
  if (body) body.scrollTop = 0;
  // زر الرجوع في الجوال (والسحب للخلف) يعيد إلى القائمة بدل الخروج
  try { if (!(history.state && history.state.tb)) history.pushState({ tb: 1 }, ""); } catch (e) {}
}
function tadBookShowList(){
  const list = document.getElementById("tbMain"), det = document.getElementById("tbDetail");
  if (!list || !det || det.hidden) return false;
  det.hidden = true; det.innerHTML = ""; list.hidden = false;
  const body = document.getElementById("sheetBody"); if (body) body.scrollTop = tbListScroll;
  return true;
}
function tadBookBack(){
  if (history.state && history.state.tb) { try { history.back(); return; } catch (e) {} }
  tadBookShowList();
}
window.addEventListener("popstate", () => {
  const sh = document.getElementById("sheet");
  if (sh && !sh.classList.contains("hidden")) tadBookShowList();
});
/* نص الدفتر كاملًا بترتيب المصحف، للمشاركة أو الحفظ في ملف */
function tadBookText(){
  const notes = lsJSON("tadNotes", {}, isObj), dates = lsJSON("tadNotesDate", {}, isObj);
  const items = Object.entries(notes).filter(([k, v]) => typeof v === "string" && v.trim())
    .map(([k, v]) => ({ v: v.trim(), w: tadNoteWhere(k), d: dates[k] || "", ay: tadNoteAyahText(k) })).filter(x => x.w).sort((a, b) => a.w.order - b.w.order);
  return "📓 دفتر التدبّر\n\n" + items.map(x => "— " + x.w.label + (x.d ? " (" + toArabicDigits(x.d.split("-").reverse().join("/")) + ")" : "") + (x.ay ? "\n﴿" + x.ay + "﴾" : "") + "\n" + x.v).join("\n\n");
}
async function tadBookShareAll(){
  try { await loadAyatData(); buildAyatIndex(); hifzPrep(); if (!self.QURAN_TEXT) await loadScriptOnce("js/quran-text.js"); } catch (e) {}
  const t = tadBookText();
  if (navigator.share) { try { await navigator.share({ title: "دفتر التدبّر", text: t }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
  try { await navigator.clipboard.writeText(t); showToast("نُسخ الدفتر كاملًا"); } catch (e) { tadBookSaveFile(); }
}
async function tadBookSaveFile(){
  try { await loadAyatData(); buildAyatIndex(); hifzPrep(); if (!self.QURAN_TEXT) await loadScriptOnce("js/quran-text.js"); } catch (e) {}
  const blob = new Blob(["\ufeff" + tadBookText()], { type: "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "tadabbur-notebook-" + new Date().toISOString().slice(0, 10) + ".txt";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  showToast("تم حفظ الدفتر في ملف على جهازك");
}
function tadBookOpen(k){
  pendingCtx = "tad";
  const w = tadNoteWhere(k); if (!w) return;
  closeSheet();
  if (w.page) openMushaf(w.page); else openMushafAtAyah(w.s, w.a);
}
function tadBookShare(k){
  const v = lsJSON("tadNotes", {}, isObj)[k], w = tadNoteWhere(k); if (!v || !w) return;
  const ay = tadNoteAyahText(k);
  handleDuaCopy("✍️ من دفتر التدبّر\n" + (ay ? "﴿" + ay + "﴾\n[" + w.label + "]" : w.label) + "\n\n" + v.trim(), "دفتر التدبّر");
}
function tadBookEdit(k){
  const v = lsJSON("tadNotes", {}, isObj)[k] || "", w = tadNoteWhere(k); if (!w) return;
  openSheet("✏️ تعديل التدبّر", `<p class="tf-range">${w.label}</p>
    <textarea id="tbEdit" class="td-note" rows="6">${escHtml(v)}</textarea>
    <div class="sheet-actions"><button class="primary" onclick="tadBookSave('${k}')">حفظ</button><button onclick="openTadBook('${k}')">رجوع</button></div>`);
}
function tadBookSave(k){
  const v = document.getElementById("tbEdit")?.value || "";
  const all = lsJSON("tadNotes", {}, isObj), meta = lsJSON("tadNotesDate", {}, isObj);
  if (v.trim()) { all[k] = v; meta[k] = meta[k] || todayKey(); } else { delete all[k]; delete meta[k]; }
  localStorage.setItem("tadNotes", JSON.stringify(all)); localStorage.setItem("tadNotesDate", JSON.stringify(meta));
  try { renderTadabburCard(); } catch (e) {}
  openTadBook(k);
  if (typeof showToast === "function") showToast("تم الحفظ");
}
function tadBookDelete(k){
  appConfirm("هل تريد حذف هذا التدبّر؟", "نعم، احذفها", () => {
    const all = lsJSON("tadNotes", {}, isObj), meta = lsJSON("tadNotesDate", {}, isObj);
    delete all[k]; delete meta[k];
    localStorage.setItem("tadNotes", JSON.stringify(all)); localStorage.setItem("tadNotesDate", JSON.stringify(meta));
    try { renderTadabburCard(); } catch (e) {}
    openTadBook();
  });
}
function openTadSetup(){
  openSheet("🌱 ختمة التدبّر", `
    <p class="tf-range">اختر مقدار الورد اليومي. لا يتقدّم الورد إلا إذا ضغطت «تدبّرت هذا الورد»، وإن فاتك يوم أكملت من حيث توقفت.</p>
    <div class="rp-grid tad-from"><label>البدء من صفحة <input type="number" id="tadFrom" min="1" max="604" value="1" inputmode="numeric"></label></div>
    <div class="opt-grid one">
      ${TAD_UNITS.map(([u, l, d]) => `<button class="opt" onclick="startTad('${u}')">${l}<small>${d}</small></button>`).join("")}
    </div>
    ${tadCountBlock("startTad", 3)}`);
}
async function startTad(unit){
  const fromPage = clampPage(document.getElementById("tadFrom")?.value || 1);
  let pos = fromPage;
  if (!tadPageUnit(unit)) {
    try { await loadAyatData(); } catch (e) { pos = 0; }
    pos = 0;
    if (typeof MUSHAF_AYAT !== "undefined") {
      const [s, a] = MUSHAF_AYAT[fromPage][2][0];
      buildAyatIndex(); hifzPrep();
      pos = HZA.findIndex(x => x[0] === s && x[1] === a);
    }
  }
  const t0 = { unit, pos: Math.max(tadPageUnit(unit) ? 1 : 0, pos), start: todayKey(), last: "", days: 0, streak: 0 };
  if (unit === "ayat") t0.n = clampN(document.getElementById("tadN")?.value, 30);
  saveTad(t0);
  closeSheet(); renderTadabburCard();
  if (typeof showToast === "function") showToast("🌱 بدأت ختمة التدبّر، بارك الله فيك");
}
/* 🌱 شريط ورد التدبّر داخل المصحف: يسجّل «تدبّرت» من الصفحة نفسها دون الخروج */
function tadWirdPages(t){
  const P = tadPortion(t);
  if (P.pages) return P.pages;
  const set = []; P.idx.forEach(i => { const [s, a] = HZA[i]; const pg = ayahPage(s, a); if (set.indexOf(pg) < 0) set.push(pg); });
  return set;
}
function tadWhereShort(pages){
  const toArabicDigits = n => currentLang() === "en" ? String(n) : window.toArabicDigits(n);
  return pages.length > 1 ? tsbL("صفحة ", "Page ") + toArabicDigits(pages[0]) + "–" + toArabicDigits(pages[pages.length - 1]) : tsbL("صفحة ", "Page ") + toArabicDigits(pages[0]);
}
function tadActive(){
  const t = getTad(); if (!t) return null;
  const finished = tadPageUnit(t.unit) ? t.pos > MUSHAF_PAGES : t.pos >= TOTAL_AYAT;
  return finished ? null : t;
}
/* شريط الورد في المصحف: للتدبّر «تدبّرت ✓» وللحفظ «حفظت ✓» */
function planBarInfo(){
  if (mushafCtx === "tad") {
    const t = tadActive(); if (!t) return null;
    const pages = tadWirdPages(t);
    let next = [];
    try { const t2 = Object.assign({}, t, { pos: t.pos + tadStep(t) }); next = tadWirdPages(t2); } catch (e) {}
    return { pages, next, today: t.last === todayKey(), done: tadDoneFromReader, lab: tsbL("ورد التدبّر: ", "Tadabbur: "), end: tsbL("خارج ورد اليوم", "Outside today's portion"), endNext: tsbL("ورد الغد: ", "Tomorrow's portion: "), btn: tsbL("تدبّرت ✓", "Done ✓") };
  }
  if (mushafCtx === "hifz") {
    const h = getHifz(); if (!h) return null;
    const seq = hifzSeq(h), nw = hifzNew(h, seq); if (!nw) return null;
    const pages = []; for (let k = nw[0]; k < nw[1]; k++) { const pg = hifzPageOf(seq, k); if (pg && pages.indexOf(pg) < 0) pages.push(pg); }
    let next = [];
    try { const nw2 = hifzNew(Object.assign({}, h, { pos: nw[1] }), seq); if (nw2) for (let k = nw2[0]; k < nw2[1]; k++) { const pg = hifzPageOf(seq, k); if (pg && next.indexOf(pg) < 0) next.push(pg); } } catch (e) {}
    return { pages, next, endNext: tsbL("ورد الغد: ", "Tomorrow's portion: "), today: h.last === todayKey(), done: hifzDoneFromReader, lab: tsbL("ورد الحفظ: ", "Memorization: "), end: tsbL("خارج ورد اليوم", "Outside today's portion"), btn: tsbL("حفظت ✓", "Memorized ✓") };
  }
  return null;
}
let planBarWait = false;
function updateTadBar(p){
  const reader = document.getElementById("mushafReader"); if (!reader) return;
  let bar = document.getElementById("tadBar");
  const drop = () => { if (bar) { bar.remove(); try { fitMushafPage(); } catch (e) {} } };
  if (mushafCtx !== "hifz") { try { hzToolLeave(); } catch (e) {} }
  if (mushafCtx !== "tad" && mushafCtx !== "hifz") return drop();
  if (typeof MUSHAF_AYAT === "undefined" || !recite.index) {
    // بيانات الآيات لم تُحمَّل بعد: نحمّلها ثم نُظهر الشريط
    if (!planBarWait) { planBarWait = true; loadAyatData().then(() => { buildAyatIndex(); planBarWait = false; updateTadBar(mushafPage); }).catch(() => { planBarWait = false; }); }
    return;
  }
  let info = null; try { info = planBarInfo(); } catch (e) { info = null; }
  if (!info || !info.pages.length) return drop();
  // بعد إنجاز ورد اليوم صار «الورد» هو ورد الغد: يظهر الشريط فيه، أو «أتممت ورد اليوم · متقدّم …» بعده
  if (info.today && (p < info.pages[0]) && mushafCtx !== "hifz") return drop();
  if (!bar) {
    bar = document.createElement("div"); bar.id = "tadBar"; bar.className = "tad-bar";
    bar.innerHTML = '<span class="tb-l"></span><div class="tb-btns"><button type="button" class="tb-listen"></button><button type="button" class="tb-tafsir"></button><button type="button" class="tb-done"></button></div>';
    const bottom = reader.querySelector(".mr-bottom");
    if (bottom) reader.insertBefore(bar, bottom); else reader.appendChild(bar);
  }
  if (mushafCtx === "hifz") { hzToolRender(bar, info, p); try { fitMushafPage(); } catch (e) {} return; }
  bar.classList.remove("hz-tools");
  if (!bar.querySelector(".tb-done")) bar.innerHTML = '<span class="tb-l"></span><div class="tb-btns"><button type="button" class="tb-listen"></button><button type="button" class="tb-tafsir"></button><button type="button" class="tb-done"></button></div>';
  bar.querySelector(".tb-done").onclick = info.done;
  const isTad = mushafCtx === "tad";
  bar.classList.add("two");
  const lb = bar.querySelector(".tb-listen"), tb = bar.querySelector(".tb-tafsir"), db = bar.querySelector(".tb-done");
  if (lb) { lb.hidden = false; lb.textContent = "🎧 " + (isTad ? tsbL("استمع للورد", "Listen") : tsbL("استمع وكرّر", "Listen & repeat")); lb.onclick = isTad ? tadListen : () => hifzListen("new"); }
  if (tb) { tb.hidden = !isTad; tb.textContent = "📘 " + tsbL("التفسير", "Tafsir"); tb.onclick = tadTafsir; }
  // في التدبّر يكون «تدبّرت هذا الورد ✓» في نافذة التفسير عند آخر آية فقط
  if (db) db.hidden = isTad;
  if (mushafCtx === "hifz" && info.pages.indexOf(p) >= 0) { try { const h = getHifz(); if (h && !(h.resume && h.resume.pos === h.pos && h.resume.page === p)) { h.resume = { pos: h.pos, page: p }; saveHifz(h); } } catch (e) {} }
  if (mushafCtx === "tad" && info.pages.indexOf(p) >= 0) { try { const r = tadResume(); if (!r || r.page !== p) tadResumeSet({ page: p }); } catch (e) {} }
  const isHz = mushafCtx === "hifz", inW = info.pages.indexOf(p) >= 0;
  // الحفظ قد يسير من آخر المصحف إلى أوله، فلا معنى لـ«متقدّم/بعد» فيه: داخل الورد أو خارجه
  const after = isHz ? !inW : p > info.pages[info.pages.length - 1];
  bar.classList.toggle("after", after);
  let prog = "";
  if (mushafCtx === "tad") { try { const g = tadProgress(getTad()); if (g) prog = " · " + (currentLang() === "en" ? g.done + "/" + g.total : numL(g.done) + "/" + numL(g.total)); } catch (e) {} }
  let afterTxt = "";
  if (isHz && (!inW || info.today)) {
    const EN = currentLang() === "en";
    afterTxt = inW ? info.endNext + tadWhereShort(info.pages) : (info.today ? (EN ? "Today's portion done" : "أتممت ورد اليوم ✅") : (EN ? "Outside today's portion" : "خارج ورد اليوم"));
  } else if (after || info.today) {
    const EN = currentLang() === "en";
    const lastW = info.today ? info.pages[0] - 1 : info.pages[info.pages.length - 1], ahead = p - lastW;
    const pgW = n => EN ? n + (n === 1 ? " page" : " pages") : (n === 1 ? "صفحة" : n === 2 ? "صفحتين" : numL(n) + (n <= 10 ? " صفحات" : " صفحة"));
    if (info.today && info.pages.indexOf(p) >= 0) afterTxt = info.endNext + tadWhereShort(info.pages);
    else if (!info.today && info.next && info.next.indexOf(p) >= 0) afterTxt = info.endNext + tadWhereShort(info.next);
    else if (info.today) afterTxt = EN ? "Today's portion done · " + pgW(ahead) + " ahead" : "أتممت ورد اليوم · متقدّم " + pgW(ahead);
    else afterTxt = EN ? pgW(ahead) + " past today's portion" : "بعد ورد اليوم بـ" + pgW(ahead);
  }
  bar.querySelector(".tb-l").textContent = afterTxt || (info.lab + tadWhereShort(info.pages) + prog);
  bar.querySelector(".tb-done").textContent = info.btn;
  try { fitMushafPage(); } catch (e) {}
}
function hifzDoneFromReader(){
  hifzDone();
  const bar = document.getElementById("tadBar"); if (bar) bar.remove();
  try { if (mushafCtx === "hifz") updateTadBar(mushafPage); fitMushafPage(); } catch (e) {}
}
function tadDoneFromReader(){
  tadDone();
  const bar = document.getElementById("tadBar"); if (bar) bar.remove();
  try { fitMushafPage(); } catch (e) {}
}
function tadDone(){
  const t = getTad(); if (!t) return;
  const today = todayKey();
  if (t.last !== today) {
    const y = new Date(); y.setDate(y.getDate() - 1);
    t.streak = t.last === todayKey(y) ? (t.streak || 0) + 1 : 1;
    t.days = (t.days || 0) + 1;
    planLog(t, today);
    t.last = today;
  }
  try { if (!tadPageUnit(t.unit)) { buildAyatIndex(); hifzPrep(); } } catch (e) {}
  t.hist = (Array.isArray(t.hist) ? t.hist : []).concat([[t.unit, t.pos]]).slice(-10);   // لزر «الرجوع للورد السابق»
  t.pos += tadStep(t);
  delete t.resume;
  saveTad(t); renderTadabburCard();
  if (typeof showToast === "function") showToast("تقبّل الله منك");
}
function openTadEdit(){
  const t = getTad(); if (!t) return;
  openSheet("تعديل ختمة التدبّر", `
    <div class="opt-grid one">
      ${TAD_UNITS.map(([u, l]) => `<button class="opt ${t.unit === u ? "on" : ""}" onclick="changeTadUnit('${u}')">${l}</button>`).join("")}
    </div>
    ${tadCountBlock("changeTadUnit", tadPageUnit(t.unit) || t.unit === "half" ? 3 : tadN(t))}
    <div class="sheet-actions">
      <button onclick="tadBack()">▶ الرجوع للورد السابق</button>
      <button onclick="appConfirm('هل تريد إلغاء ختمة التدبّر؟','نعم، ألغِ الختمة',()=>{saveTad(null);closeSheet();renderTadabburCard();})">إلغاء ختمة التدبّر</button>
    </div>`);
}
async function changeTadUnit(unit){
  const t = getTad(); if (!t) { closeSheet(); return; }
  if (unit === "ayat") {   // عدد آيات: يبقى الموضع كما هو
    const n = clampN(document.getElementById("tadN")?.value, 30);
    if (tadPageUnit(t.unit)) { try { await loadAyatData(); buildAyatIndex(); hifzPrep(); } catch (e) { return; }
      const [s, a] = MUSHAF_AYAT[clampPage(t.pos)][2][0]; t.pos = HZA.findIndex(x => x[0] === s && x[1] === a); }
    t.unit = "ayat"; t.n = n; saveTad(t); closeSheet(); renderTadabburCard(); return;
  }
  if (t.unit === unit) { closeSheet(); return; }
  try { await loadAyatData(); buildAyatIndex(); hifzPrep(); } catch (e) { return; }
  if (tadPageUnit(unit) && !tadPageUnit(t.unit)) {
    const [s, a] = HZA[Math.min(t.pos, TOTAL_AYAT - 1)];
    t.pos = recite.index[s * 1000 + a];
  } else if (!tadPageUnit(unit) && tadPageUnit(t.unit)) {
    const [s, a] = MUSHAF_AYAT[clampPage(t.pos)][2][0];
    t.pos = HZA.findIndex(x => x[0] === s && x[1] === a);
  }
  t.unit = unit; delete t.n; saveTad(t); closeSheet(); renderTadabburCard();
}
function tadBack(){
  const t = getTad(); if (!t) return;
  const last = Array.isArray(t.hist) && t.hist.length ? t.hist[t.hist.length - 1] : null;
  if (last && last[0] === t.unit && typeof last[1] === "number" && last[1] < t.pos) {   // الورد السابق كما كان تمامًا
    t.hist.pop(); t.pos = last[1]; saveTad(t); closeSheet(); renderTadabburCard(); return;
  }
  if (t.unit === "half") {   // بداية نصف الوجه السابق
    try { buildAyatIndex(); hifzPrep(); } catch (e) { return; }
    let i = Math.max(0, t.pos - 1);
    const key = j => { const [s, a] = HZA[j]; return ayahPage(s, a) * 2 + ayahHalf(s, a); };
    const k0 = key(i);
    while (i > 0 && key(i - 1) === k0) i--;
    t.pos = i;
  } else if (tadPageUnit(t.unit)) {
    t.pos = Math.max(1, t.pos - (t.unit === "page2" ? 2 : 1));
  } else {   // عدد آيات: نرجع داخل السورة نفسها
    try { buildAyatIndex(); hifzPrep(); } catch (e) { return; }
    const n = tadN(t); let i = Math.max(0, t.pos - 1); const s0 = HZA[i][0]; let k = 1;
    while (k < n && i > 0 && HZA[i - 1][0] === s0) { i--; k++; }
    t.pos = i;
  }
  saveTad(t); closeSheet(); renderTadabburCard();
}
async function tadFirst(){
  const t = getTad();
  await loadAyatData(); buildAyatIndex(); hifzPrep();
  const P = tadPortion(t);
  if (P.page) { const [s, a] = MUSHAF_AYAT[P.page][2][0]; return [s, a, P.page]; }
  const [s, a] = HZA[P.idx[0]];
  return [s, a, recite.index[s * 1000 + a]];
}
async function tadTafsir(){
  pendingCtx = "tad";
  const t = getTad(); if (!t) return;
  // يفتح تفسير آخر آية كنت عندها (التي قرأت تفسيرها أو استمعت إليها)، ومنها «التالي»
  try { await loadAyatData(); buildAyatIndex(); hifzPrep(); const r = tadResume(t);
    if (r && r.gi !== undefined && HZA[r.gi]) { const [ns, na] = HZA[r.gi];
      const rd = document.getElementById("mushafReader");
      if (rd && !rd.classList.contains("hidden") && mushafCtx === "tad") { const pg = recite.index[ns * 1000 + na]; if (pg && pg !== mushafPage) showMushafPage(pg); openTafsir(ns, na); }
      else { openMushafAtAyah(ns, na); setTimeout(() => openTafsir(ns, na), 700); }
      return; } } catch (e) {}
  // التفسير آيةً آية (مع خانة التدبّر لكل آية)، والانتقال بزر «التالي»
  const [s, a, p] = await tadFirst();
  if (tadPageUnit(t.unit)) { openMushaf(p); setTimeout(() => openTafsir(s, a), 700); return; }
  openTafsir(s, a);
}
async function tadOpenMushaf(){
  pendingCtx = "tad";
  const t = getTad(); if (!t) return;
  try { await loadAyatData(); buildAyatIndex(); hifzPrep(); const g = tadProgress(t), r = tadResume(t);
    if (g && g.next) { openMushafAtAyah(g.next[0], g.next[1]); return; }
    if (r && r.page) { openMushaf(r.page); return; } } catch (e) {}
  const [s, a, p] = await tadFirst();
  if (tadPageUnit(t.unit)) openMushaf(p); else openMushafAtAyah(s, a);
}
async function tadListen(){
  pendingCtx = "tad";
  unlockReciteAudio();
  const t = getTad(); if (!t) return;
  try { await loadAyatData(); } catch (e) { return; }
  buildAyatIndex(); hifzPrep();
  const list = tadWirdAyat(t); if (!list.length) return;
  const g = tadProgress(t);
  const [s0, a0] = g && g.next ? g.next : HZA[list[0]];
  const [sl, al] = HZA[list[list.length - 1]];
  const p0 = recite.index[s0 * 1000 + a0];
  const rd = document.getElementById("mushafReader");
  if (!rd || rd.classList.contains("hidden") || mushafCtx !== "tad") openMushaf(p0); else if (mushafPage !== p0) showMushafPage(p0);
  setTimeout(() => {
    recite.active = true;
    reciteRange.on = false;
    // يتوقف بعد آخر آية في الورد (وجه، وجهان، نصف وجه، أو عدد آيات، ولو امتد إلى سورة أخرى)
    reciteTimer.mode = "upto"; reciteTimer.stopKey = sl * 1000 + al; reciteTimer.msg = currentLang() === "en" ? "Recitation of the portion ended" : "انتهت تلاوة الورد";
    playAyah(s0, a0, true);
  }, 600);
}


/* =========================================================
   📗 خطة الحفظ والمراجعة
   حفظ جديد كل يوم + مراجعة قريبة (آخر ٥ أوراد) + مراجعة بعيدة
   تدور على المحفوظ القديم. لا يتقدّم إلا بضغط «حفظت ورد اليوم».
   ========================================================= */
function getHifz(){ return lsJSON("hifzPlan", null, v => isObj(v) && (typeof v.unit === "string" || (typeof v.unit === "number" && v.unit >= 1)) && typeof v.pos === "number" && isArr(v.hist) && typeof v.start === "string"); }
function saveHifz(h){ if (h) localStorage.setItem("hifzPlan", JSON.stringify(h)); else localStorage.removeItem("hifzPlan"); }
var hifzSurahStart = null, HZA = null;   // var: تُستخدم قبل موضعها في الملف
/* ترتيب الآيات من بيانات صفحات مصحف المدينة نفسها (بلا أي نص آخر) */
/* نصف الوجه حسب موضع بداية الآية في صفحتها (منتصف أسطر الصفحة فعلًا، لا عدد الآيات) */
var _pgMid = {};
function pageMidY(p){
  if (_pgMid[p] !== undefined) return _pgMid[p];
  let lo = Infinity, hi = -Infinity;
  for (const r of MUSHAF_AYAT[p][2]) { const f = r[2]; for (let i = 0; i < f.length; i += 4) { lo = Math.min(lo, f[i+2], f[i+3]); hi = Math.max(hi, f[i+2], f[i+3]); } }
  return (_pgMid[p] = (lo + hi) / 2);
}
function ayahHalf(s, a){   // 0 = النصف الأعلى، 1 = النصف الأسفل (من صفحة بداية الآية)
  buildAyatIndex();
  const p = recite.index[s * 1000 + a];
  if (p <= 2) return 0;   // صفحتا الفاتحة وأول البقرة قصيرتان مزخرفتان: كل واحدة منهما بقدر نصف وجه
  const e = findAyahOnPage(p, s, a); if (!e) return 0;
  const f = e[2];
  return Math.min(f[2], f[3]) < pageMidY(p) ? 0 : 1;
}
function ayahPage(s, a){ buildAyatIndex(); return recite.index[s * 1000 + a]; }
function clampN(v, max){ v = parseInt(v, 10); return isNaN(v) ? 1 : Math.min(max, Math.max(1, v)); }
/* مدة الختم التقريبية بعدد الأيام: «نحو سنة و8 أشهر» */
function khatmDur(days){
  const en = typeof currentLang === "function" && currentLang() === "en";
  let y = Math.floor(days / 365), m = Math.round((days % 365) / 30.4);
  if (m === 12) { y++; m = 0; }
  if (en) return "completes in about " + [y ? y + (y === 1 ? " year" : " years") : "", m ? m + (m === 1 ? " month" : " months") : ""].filter(Boolean).join(" ") || "completes in about a month";
  const ys = y === 0 ? "" : y === 1 ? "سنة" : y === 2 ? "سنتين" : y <= 10 ? y + " سنوات" : y + " سنة";
  const ms = m === 0 ? "" : m === 1 ? "شهر" : m === 2 ? "شهرين" : m + " أشهر";
  return "تُختم في نحو " + ([ys, ms].filter(Boolean).join(" و") || "شهر");
}

function hifzPrep(){
  if (hifzSurahStart) return;
  HZA = []; const seen = new Set();
  for (let p = 1; p <= MUSHAF_PAGES; p++) for (const [s, a] of MUSHAF_AYAT[p][2]) {
    if (!seen.has(s * 1000 + a)) { seen.add(s * 1000 + a); HZA.push([s, a]); }
  }
  HZA.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  hifzSurahStart = [];
  HZA.forEach(([s], i) => { if (hifzSurahStart[s] === undefined) hifzSurahStart[s] = i; });
  hifzSurahStart[115] = HZA.length;
}
function hifzSeq(h){
  buildAyatIndex(); hifzPrep();
  const out = [];
  const order = h.dir === "back" ? Array.from({ length: h.from }, (_, i) => h.from - i)
                                 : Array.from({ length: 115 - h.from }, (_, i) => h.from + i);
  order.forEach(s => { for (let i = hifzSurahStart[s]; i < hifzSurahStart[s + 1]; i++) out.push(i); });
  return out;
}
/* ورد الحفظ الجديد: لا يتجاوز نهاية السورة */
function hifzPageOf(seq, k){ const [s, a] = HZA[seq[k]]; return recite.index ? recite.index[s * 1000 + a] : 0; }
function hifzNew(h, seq){
  if (h.pos >= seq.length) return null;
  if (h.unit === "page" || h.unit === "half" || h.unit === "page2") {   // وجه أو نصف وجه أو وجهان من المصحف
    buildAyatIndex();
    const pg = hifzPageOf(seq, h.pos);
    let end = h.pos;
    while (end < seq.length && hifzPageOf(seq, end) === pg) end++;
    if (h.unit === "page2" && end < seq.length) { const pg2 = hifzPageOf(seq, end); while (end < seq.length && hifzPageOf(seq, end) === pg2) end++; }
    if (h.unit === "half") {   // الآيات المتتالية من النصف نفسه (الأعلى أو الأسفل) في الوجه
      const [s0, a0] = HZA[seq[h.pos]]; const hf = ayahHalf(s0, a0);
      let e2 = h.pos + 1;
      while (e2 < end && ayahHalf(...HZA[seq[e2]]) === hf) e2++;
      end = e2;
    }
    return [h.pos, end];
  }
  const s0 = HZA[seq[h.pos]][0];
  let end = h.pos;
  while (end < seq.length && end - h.pos < h.unit && HZA[seq[end]][0] === s0) end++;
  return [h.pos, end];
}
/* نص مختصر لمدى من الآيات: «سورة النبأ ١–١٥ · سورة النازعات ١–٥» */
function hifzRangeLabel(seq, from, to){
  const parts = [];
  for (let k = from; k < to; k++) {
    const [s, a] = HZA[seq[k]];
    const last = parts[parts.length - 1];
    if (last && last.s === s && a === last.b + 1) last.b = a; else parts.push({ s, a, b: a });
  }
  const d = n => toArabicDigits(n);
  return parts.map(p => "سورة " + quranSurahs[p.s - 1].n + " " + (p.a === p.b ? d(p.a) : d(p.a) + "–" + d(p.b))).join(" · ");
}
function hifzRecent(h){
  const hist = h.hist || [];
  const last = hist.slice(-(+h.recN || 5));
  return last.length ? [last[0][0], last[last.length - 1][1]] : null;
}
/* المحفوظ القديم: ما حفظته في الخطة قبل المراجعة القريبة، ومعه «السور المحفوظة» التي حدّدتها خارج ترتيب الخطة */
function hifzFarSeq(h, seq){
  const rec = hifzRecent(h);
  const oldEnd = rec ? rec[0] : h.pos;
  const pool = seq.slice(0, Math.max(0, oldEnd));
  let sel = []; try { sel = getHifzSurahs(); } catch (e) {}
  if (sel.length) {
    const nw = hifzNew(h, seq);
    const inPlan = new Set(seq.slice(0, nw ? nw[1] : h.pos));
    sel.slice().sort((x, y) => x - y).forEach(su => {
      for (let i = hifzSurahStart[su]; i < hifzSurahStart[su + 1]; i++) if (!inPlan.has(i)) pool.push(i);
    });
  }
  return pool;
}
function hifzFar(h, seq){
  const pool = hifzFarSeq(h, seq);
  const oldEnd = pool.length;
  if (oldEnd <= 0) return null;
  let start = (h.far || 0) >= oldEnd ? 0 : (h.far || 0);
  const pages = new Set();
  let end = start;
  while (end < oldEnd) {
    const [s, a] = HZA[pool[end]];
    const pg = recite.index ? recite.index[s * 1000 + a] : Math.floor(end / 15);
    if (!pages.has(pg) && pages.size >= h.farPages) break;
    pages.add(pg); end++;
  }
  const r = [start, end]; r.seq = pool;
  return r;
}
/* مقطع من صورة صفحة مصحف المدينة يضم آيات معيّنة، مع تظليل خفيف للآيات
   (طبقة فوق الصورة فقط، والصورة نفسها لا تتغير). الصور تُحمَّل عند ظهورها. */
/* مقتطفات الآيات (البحث، وورد الحفظ والتدبّر) بخط المصحف المكتوب: الأسطر التي فيها الآيات كما في صفحتها */
function mushafCrops(list, opts = {}){
  if (mushafMode() !== "text") return mushafCropsImg(list, opts);
  buildAyatIndex();
  const byPage = new Map();
  list.forEach(([s, a]) => {
    const p = recite.index[s * 1000 + a];
    [p - 1, p].forEach(pp => {   // الآية قد تبدأ في صفحة وتنتهي في التالية
      if (pp < 1 || !findAyahOnPage(pp, s, a)) return;
      if (!byPage.has(pp)) byPage.set(pp, []);
      byPage.get(pp).push([s, a]);
    });
  });
  let html = "";
  [...byPage.keys()].sort((x, y) => x - y).forEach(p => {
    const items = byPage.get(p), [s0, a0] = items[0];
    html += `<div class="tcrop" data-p="${p}" data-ay="${items.map(x => x.join(":")).join(",")}" data-whole="${opts.whole ? 1 : ""}" role="img" aria-label="صفحة ${p}" onclick="cropOpen(this,${s0},${a0})"><div class="mr-txt tc-box" dir="rtl" data-noi18n></div></div>
      ${opts.noCaption ? "" : `<small class="hz-pg">صفحة ${toArabicDigits(p)} من مصحف المدينة · اضغط لفتح الصفحة كاملة</small>`}`;
  });
  clearTimeout(tcropT); tcropT = setTimeout(hydrateTxtCrops, 0);
  return html;
}
let tcropT = null, tcropRO = null;
async function hydrateTxtCrops(){
  const els = [...document.querySelectorAll(".tcrop:not(.done)")];
  if (!els.length) return;
  try { await loadTxtLayout(); await loadTxtFont("qpcqc", "qc.woff2"); await loadTxtFont("qpcsn", "sn.woff2"); } catch (e) { return; }
  if (!tcropRO && typeof ResizeObserver !== "undefined") tcropRO = new ResizeObserver(es => es.forEach(en => fitTxtCrop(en.target)));
  for (const el of els) {
    if (!el.isConnected || el.classList.contains("done")) continue;
    const p = +el.dataset.p, box = el.querySelector(".tc-box");
    try { await loadTxtFont("qpcp" + p, "p" + p + ".woff2"); }
    catch (e) { box.textContent = tr("تعذّر تحميل الصفحة. تأكد من الاتصال بالإنترنت."); continue; }
    el.classList.add("done");
    const whole = el.dataset.whole === "1", sel = new Set(el.dataset.ay.split(","));
    box.style.fontFamily = "qpcp" + p;
    box.innerHTML = txtLayout[p - 1].filter(ln => whole || (typeof ln[0] === "number" && ln[2].some(([s, a]) => sel.has(s + ":" + a))))
      .map(ln => txtLineHtml(ln, whole ? null : sel)).join("");
    fitTxtCrop(el);
    if (tcropRO) tcropRO.observe(el);
  }
}
function fitTxtCrop(el){
  const box = el.querySelector(".tc-box"), W = el.clientWidth;
  if (!box || !box.firstChild || W < 40 || el._w === W) return;
  el._w = W;
  const PX = 0.3, LH = 1.78, fs = W / (1 / TXT_K + 2 * PX);
  box.style.fontSize = fs + "px";
  box.style.padding = (fs * 0.2) + "px " + (fs * PX) + "px";
  box.style.setProperty("--lh", (fs * LH) + "px");
  fitTxtLines(box, fs, W - 2 * fs * PX, LH);
}
function mushafCropsImg(list, opts = {}){
  buildAyatIndex();
  const byPage = new Map();
  list.forEach(([s, a]) => {
    const p = recite.index[s * 1000 + a];
    [p - 1, p].forEach(pp => {   // الآية قد تبدأ في صفحة وتنتهي في التالية
      if (pp < 1 || !findAyahOnPage(pp, s, a)) return;
      if (!byPage.has(pp)) byPage.set(pp, []);
      byPage.get(pp).push([s, a]);
    });
  });
  let html = "";
  [...byPage.keys()].sort((x, y) => x - y).forEach(p => {
    const items = byPage.get(p);
    const [H, dy] = MUSHAF_AYAT[p];
    const hd = dy * 0.47;
    let top = Infinity, bottom = -Infinity, polys = "";
    items.forEach(([s, a]) => {
      ayahBands(p, findAyahOnPage(p, s, a)[2]).forEach(b => {
        polys += bandRectSvg(b);
        top = Math.min(top, b.top); bottom = Math.max(bottom, b.bottom);
      });
    });
    if (opts.whole) { top = 0; bottom = H; }
    top = Math.max(0, top - dy * 0.35); bottom = Math.min(H, bottom + dy * 0.35);
    const ch = bottom - top;
    const [s0, a0] = items[0];
    html += `<div class="mcrop" style="aspect-ratio:1000/${ch.toFixed(0)}" role="img" aria-label="صفحة ${p}" onclick="cropOpen(this,${s0},${a0})">
      <img src="${mushafSrc(p)}" loading="lazy" alt="" style="margin-top:-${(top / 10).toFixed(2)}%">
      <svg viewBox="0 ${top.toFixed(0)} 1000 ${ch.toFixed(0)}" preserveAspectRatio="none">${opts.whole ? "" : polys}</svg></div>
      ${opts.noCaption ? "" : `<small class="hz-pg">صفحة ${toArabicDigits(p)} من مصحف المدينة · اضغط لفتح الصفحة كاملة</small>`}`;
  });
  return html;
}
function hifzMushafCrops(seq, from, to){
  const list = [];
  for (let k = from; k < to; k++) list.push(HZA[seq[k]]);
  return mushafCrops(list);
}
function hifzUnitLabel(n){ return n === "page2" ? "وجهان يوميًا" : n === "page" ? "وجه يوميًا" : n === "half" ? "نصف وجه يوميًا" : n === 1 ? "آية يوميًا" : n === 2 ? "آيتان يوميًا" : toArabicDigits(n) + (n <= 10 ? " آيات" : " آية") + " يوميًا"; }
const HIFZ_UNITS = [["half","نصف وجه"],["page","وجه كامل"],["page2","وجهان"],["n","عدد آيات أحدده…"]];
/* اختيار المقدار + خانة عدد الآيات (تظهر عند اختيار «عدد آيات») */
function hifzUnitField(id, sel){
  const isN = typeof sel === "number";
  return `<select id="${id}" onchange="document.getElementById('${id}N').hidden=this.value!=='n'">${HIFZ_UNITS.map(([v, t]) => `<option value="${v}" ${(isN ? v === "n" : v === sel) ? "selected" : ""}>${t}</option>`).join("")}</select>
    <input type="number" id="${id}N" min="1" max="30" value="${isN ? sel : 5}" inputmode="numeric" aria-label="عدد الآيات كل يوم" ${isN ? "" : "hidden"}>`;
}
function readHifzUnit(id){ const v = document.getElementById(id).value; return v === "n" ? clampN(document.getElementById(id + "N").value, 30) : v; }

async function renderHifzCard(){
  setTimeout(updateQuranTiles, 0);
  const box = document.getElementById("hifzCard");
  if (!box) return;
  const h = getHifz();
  if (!h) {
    box.innerHTML = `<div class="kh-empty"><b>📗 خطة الحفظ والمراجعة</b><span>حفظ جديد كل يوم مع مراجعة القريب والبعيد، والاستماع والتكرار بصوت الحصري.</span>
      <button onclick="openHifzSetup()">ابدأ خطة حفظ</button></div>`;
    return;
  }
  if (typeof MUSHAF_AYAT === "undefined") {
    box.innerHTML = `<div class="kh-top"><b>📗 خطة الحفظ والمراجعة</b></div><p class="tf-loading">جارٍ تحميل الآيات…</p>`;
    try { await loadAyatData(); buildAyatIndex(); }
    catch (e) { box.innerHTML = `<div class="kh-top"><b>📗 خطة الحفظ والمراجعة</b></div><p class="tf-loading">تعذّر تحميل الآيات. تأكد من الاتصال.</p>`; return; }
  }
  buildAyatIndex();
  const seq = hifzSeq(h);
  const nw = hifzNew(h, seq);
  const memorized = Math.min(h.pos, seq.length);
  const pct = Math.floor(memorized / TOTAL_AYAT * 1000) / 10;
  const EN = currentLang() === "en";
  const pctL = EN ? String(pct) : toArabicDigits(String(pct)).replace(".", "٫");
  const memTxt = EN ? "Memorized " + memorized + (memorized === 1 ? " verse" : " verses") + " (" + pct + "% of the Quran)" : "حفظت " + (memorized === 1 ? "آية واحدة" : memorized === 2 ? "آيتين" : numL(memorized) + (memorized % 100 >= 3 && memorized % 100 <= 10 ? " آيات" : " آية")) + " (" + pctL + "٪ من القرآن)";
  if (!nw) {
    box.innerHTML = `<div class="kh-done"><b>🎉 أتممت خطة الحفظ، جعله الله حجة لك</b>
      <span>«خيركم من تعلّم القرآن وعلّمه»</span>
      <button onclick="openHifzEdit()">مراجعة أو خطة جديدة</button></div>`;
    return;
  }
  const doneToday = h.last === todayKey();
  const ayat = hifzMushafCrops(seq, nw[0], nw[1]);
  const rec = hifzRecent(h), far = hifzFar(h, seq);
  const revBlock = (title, r, kind) => r ? `
    <div class="hz-rev">
      <div class="hz-range"><b>${title}</b><span>${hifzRangeLabel(r.seq || seq, r[0], r[1])}</span></div>
      <div class="td-tools">
        <button onclick="hifzListen('${kind}')">🎧 استمع</button>
        <button onclick="hifzOpen('${kind}')">📖 المصحف</button>
      </div>
    </div>` : "";
  box.innerHTML = `
    <div class="kh-top"><b>📗 خطة الحفظ · ${hifzUnitLabel(h.unit)}</b><small>${h.days ? toArabicDigits(h.days) + " يوم" + (h.streak > 1 ? " · 📆 " + toArabicDigits(h.streak) + " متتالية" : "") : ""}</small></div>
    <div class="kh-bar"><span style="width:${pct}%"></span></div>
    <div class="kh-row"><span>${memTxt}</span></div>
    <div class="kh-row kh-range"><span>${doneToday ? (EN ? "✅ Today's portion done · Next:" : "✅ أتممت ورد اليوم · التالي:") : (EN ? "Today:" : "ورد اليوم:")}</span> <span>${hifzRangeLabel(seq, nw[0], nw[1])}</span>${rec || far ? `<span>${EN ? " · with review" : " · مع المراجعة"}</span>` : ""}</div>
    ${!doneToday && hifzResumeText(h, seq, nw) ? `<div class="kh-row td-resume">${hifzResumeText(h, seq, nw)}</div>` : ""}
    <div class="kh-actions">
      <button class="primary" onclick="openHifzToday()">📗 افتح ورد الحفظ</button>
      <button onclick="openHifzEdit()">تعديل</button>
      <button onclick="openPlanCal('hifz')">📆 السجل</button>
    </div>`;
  hifzFullHtml = `
    <div class="kh-top"><b>📗 خطة الحفظ · ${hifzUnitLabel(h.unit)}</b><small>${h.days ? toArabicDigits(h.days) + " يوم" + (h.streak > 1 ? " · 📆 " + toArabicDigits(h.streak) + " متتالية" : "") : ""}</small></div>
    <div class="kh-bar"><span style="width:${pct}%"></span></div>
    <div class="kh-row kh-range">${memTxt}</div>
    <div class="hz-step"><b>${numL(1)}</b><span>احفظ</span></div>
    <div class="hz-rg">${hifzRangeLabel(seq, nw[0], nw[1])}</div>
    ${hifzResumeText(h, seq, nw) ? `<div class="td-resume">${hifzResumeText(h, seq, nw)}</div>` : ""}
    <div class="hz-new">${ayat}</div>
    <div class="td-tools">
      <button onclick="hifzListen('new')">🎧 استمع وكرّر ٣ مرات</button>
      <button onclick="hifzOpen('new')">📖 المصحف</button>
      <button onclick="hifzTafsir()">📘 التفسير</button>
    </div>
    <div class="hz-step"><b>${numL(2)}</b><span>راجع</span></div>
    ${rec || far ? revBlock("آخر ما حفظت", rec, "rec") + revBlock("من محفوظك القديم", far, "far")
      : `<p class="hz-note">تبدأ المراجعة بعد أن تسجّل أول ورد.</p>`}
    <div class="hz-step"><b>${numL(3)}</b><span>${doneToday ? "أتممت ورد اليوم ✅" : "اختبر نفسك وسجّل"}</span></div>
    <div class="kh-actions hz-flow" id="hzFlow">
      <p class="hz-q">${doneToday ? "هذا ورد الغد إن أحببت أن تتقدّم." : "«اختبرني» يغطّي الآيات لتقرأها من حفظك ثم تقارن."}</p>
      <button class="primary" onclick="hifzTestStart()">🙈 اختبرني</button>
      <button onclick="hifzDone()">${doneToday ? "✅ حفظت ورد الغد" : "✅ حفظت ورد اليوم"}</button>
    </div>`;
  if (hifzSheetOpen()) closeSheet();
  try { if (mushafCtx === "hifz") updateTadBar(mushafPage); } catch (e) {}
}
var hifzFullHtml = "";
function hifzSheetOpen(){ const sh = document.getElementById("sheet"); return sh && !sh.classList.contains("hidden") && document.getElementById("sheetBody")?.querySelector(".hifz-full"); }
/* «افتح ورد الحفظ»: يفتح المصحف مباشرة على الورد، وأدوات الحفظ كلها في شريط المصحف */
async function openHifzToday(){
  const h = getHifz(); if (!h) return;
  try { await loadAyatData(); } catch (e) { return; }
  buildAyatIndex(); hifzPrep();
  hzTool.seg = "new"; hzToolReset();
  const seq = hifzSeq(h), nw = hifzNew(h, seq); if (!nw) return;
  const p = h.resume && h.resume.pos === h.pos && h.resume.page ? h.resume.page : hifzPageOf(seq, nw[0]);
  pendingCtx = "hifz"; openMushaf(p);
}
function hifzSurahOptions(sel){
  return quranSurahs.map((x, i) => `<option value="${i + 1}" ${i + 1 === sel ? "selected" : ""}>${toArabicDigits(i + 1)}. ${x.n}</option>`).join("");
}
function openHifzSetup(){
  openSheet("📗 خطة الحفظ والمراجعة", `
    <p class="tf-range">كل يوم: حفظ جديد، ومراجعة لآخر ما حفظت، ومراجعة لجزء من محفوظك القديم. لا يتقدّم الورد إلا إذا ضغطت «حفظت ورد اليوم»، وإن فاتك يوم أكملت من حيث توقفت.</p>
    <div class="rp-grid hz-setup">
      <label>اتجاه الحفظ
        <select id="hzDir" onchange="document.getElementById('hzFrom').value=this.value==='back'?114:1">
          <option value="back">من سورة الناس صعودًا (جزء عمّ أولًا)</option>
          <option value="fwd">من سورة الفاتحة نزولًا</option>
        </select></label>
      <label>البداية من سورة <select id="hzFrom">${hifzSurahOptions(114)}</select></label>
      <label>الحفظ الجديد كل يوم
        ${hifzUnitField("hzUnit", "half")}</label>
      <label>المراجعة البعيدة كل يوم
        <select id="hzFar"><option value="1">صفحة واحدة</option><option value="2" selected>صفحتان</option><option value="4">٤ صفحات</option><option value="10">نصف جزء</option></select></label>
      <label>المراجعة القريبة <select id="hzRecN"><option value="3">آخر ٣ أوراد</option><option value="5" selected>آخر ٥ أوراد</option><option value="7">آخر ٧ أوراد</option></select></label>
      <label>سور أحفظها مسبقًا من البداية <select id="hzPre">${Array.from({ length: 41 }, (_, i) => `<option value="${i}">${i ? toArabicDigits(i) + " سورة" : "لا شيء"}</option>`).join("")}</select></label>
    </div>
    <div class="sheet-actions"><button class="primary" onclick="startHifz()">ابدأ الخطة</button></div>`);
}
async function startHifz(){
  const dir = document.getElementById("hzDir").value;
  const from = +document.getElementById("hzFrom").value;
  const unit = readHifzUnit("hzUnit");
  const farPages = +document.getElementById("hzFar").value;
  const pre = +document.getElementById("hzPre").value;
  const recN = +(document.getElementById("hzRecN") || {}).value || 5;
  try { await loadAyatData(); buildAyatIndex(); } catch (e) { appAlert("تعذّر تحميل بيانات المصحف. تأكد من الاتصال."); return; }
  hifzPrep();
  const h = { dir, from, unit, farPages, recN, pos: 0, far: 0, hist: [], start: todayKey(), last: "", days: 0, streak: 0 };
  if (pre) {   // السور المحفوظة مسبقًا تدخل في المراجعة البعيدة
    const seq = hifzSeq(h);
    let k = 0, n = 0;
    while (k < seq.length && n < pre) { const s = HZA[seq[k]][0]; while (k < seq.length && HZA[seq[k]][0] === s) k++; n++; }
    h.pos = k;
  }
  saveHifz(h); closeSheet(); renderHifzCard();
  if (typeof showToast === "function") showToast("📗 بدأت خطة الحفظ، يسّر الله لك");
}
function hifzDone(){
  const h = getHifz(); if (!h) return;
  const seq = hifzSeq(h);
  const nw = hifzNew(h, seq); if (!nw) return;
  const far = hifzFar(h, seq);
  const today = todayKey();
  if (h.last !== today) {
    const y = new Date(); y.setDate(y.getDate() - 1);
    h.streak = h.last === todayKey(y) ? (h.streak || 0) + 1 : 1;
    h.days = (h.days || 0) + 1;
    planLog(h, today);
    h.last = today;
  }
  h.hist = (h.hist || []).concat([nw]).slice(-30);
  h.pos = nw[1];
  delete h.resume;
  if (far) h.far = far[1];
  saveHifz(h); renderHifzCard(); updateQuranTiles();
  if (typeof showToast === "function") showToast("بارك الله في حفظك");
}
function hifzRangeOf(kind){
  const h = getHifz(); if (!h) return null;
  const seq = hifzSeq(h);
  const r = kind === "new" ? hifzNew(h, seq) : kind === "rec" ? hifzRecent(h) : hifzFar(h, seq);
  if (!r) return null;
  const sq = r.seq || seq;
  const [s, a] = HZA[sq[r[0]]];
  const [s2, a2] = HZA[sq[r[1] - 1]];
  const keys = []; for (let k = r[0]; k < r[1]; k++) { const [x, y] = HZA[sq[k]]; keys.push(x * 1000 + y); }
  return { s, a, s2, a2, keys };
}
function hifzOpen(kind){
  const h = getHifz();
  if (kind === "new" && h && h.resume && h.resume.pos === h.pos && h.resume.page) { pendingCtx = "hifz"; openMushaf(h.resume.page); return; }
  const r = hifzRangeOf(kind); if (r) { pendingCtx = "hifz"; openMushafAtAyah(r.s, r.a); }
}
/* «تابع من صفحة …» إذا كان ورد الحفظ أكثر من صفحة وتوقفت في منتصفه */
function hifzResumeText(h, seq, nw){
  try {
    if (!h.resume || h.resume.pos !== h.pos) return "";
    const first = hifzPageOf(seq, nw[0]);
    if (!first || h.resume.page <= first) return "";
    return currentLang() === "en" ? "Continue from page " + h.resume.page : "تابع من صفحة " + numL(h.resume.page);
  } catch (e) { return ""; }
}
function hifzTafsir(){ const r = hifzRangeOf("new"); if (r) openTafsir(r.s, r.a); }
async function hifzListen(kind, opt){
  pendingCtx = "hifz";
  unlockReciteAudio();
  try { await loadAyatData(); } catch (e) { return; }
  buildAyatIndex(); hifzPrep();
  const r = hifzRangeOf(kind); if (!r) return;
  const p0 = recite.index[r.s * 1000 + r.a];
  const rd = document.getElementById("mushafReader");
  if (!rd || rd.classList.contains("hidden") || mushafCtx !== "hifz") { pendingCtx = "hifz"; openMushaf(p0); } else if (mushafPage !== p0) showMushafPage(p0);
  const o = opt || hzListenOpt(kind);
  const times = Math.max(1, +o.w || 1), each = Math.max(1, +o.e || 1), EN = currentLang() === "en";
  setTimeout(() => {
    recite.active = true; recite.repeat = false;
    reciteRange.on = false;
    // آيات الورد بترتيب الخطة نفسه، ويتوقف بعد آخرها، ويعيد الحفظ الجديد ٣ مرات
    reciteTimer.mode = "list"; reciteTimer.list = r.keys; reciteTimer.idx = 0; reciteTimer.loops = times; reciteTimer.loop = 1; reciteTimer.each = each; reciteTimer.eachDone = 1;
    reciteTimer.msg = EN ? "Recitation of the portion ended" : (times > 1 ? "✅ انتهى تكرار الورد" : "انتهت تلاوة الورد");
    playAyah(r.s, r.a, true);
    updateReciteUI();
    if (times > 1 && typeof showToast === "function") showToast(EN ? "🔁 The portion repeats " + times + " times" : "🔁 يتكرر الورد " + numL(times) + (times <= 10 ? " مرات" : " مرة") + " ثم يتوقف");
  }, 600);
}
function openHifzEdit(){
  const h = getHifz(); if (!h) return;
  openSheet("تعديل خطة الحفظ", `
    <div class="rp-grid hz-setup">
      <label>الحفظ الجديد كل يوم
        ${hifzUnitField("hzUnitE", h.unit)}</label>
      <label>المراجعة البعيدة كل يوم
        <select id="hzFarE">${[[1,"صفحة واحدة"],[2,"صفحتان"],[4,"٤ صفحات"],[10,"نصف جزء"]].map(([v,t]) => `<option value="${v}" ${v === h.farPages ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <label>المراجعة القريبة
        <select id="hzRecNE">${[[3,"آخر ٣ أوراد"],[5,"آخر ٥ أوراد"],[7,"آخر ٧ أوراد"]].map(([v,t]) => `<option value="${v}" ${v === (+h.recN || 5) ? "selected" : ""}>${t}</option>`).join("")}</select></label>
    </div>
    <div class="sheet-actions">
      <button class="primary" onclick="saveHifzEdit()">حفظ التعديل</button>
      <button onclick="hifzBack()">▶ الرجوع للورد السابق</button>
      <button onclick="appConfirm('هل تريد إلغاء خطة الحفظ؟','نعم، ألغِ الخطة',()=>{saveHifz(null);closeSheet();renderHifzCard();})">إلغاء خطة الحفظ</button>
    </div>`);
}
function saveHifzEdit(){
  const h = getHifz(); if (!h) return;
  h.unit = readHifzUnit("hzUnitE");
  h.farPages = +document.getElementById("hzFarE").value;
  h.recN = +document.getElementById("hzRecNE").value || 5;
  saveHifz(h); closeSheet(); renderHifzCard();
}
function hifzBack(){
  const h = getHifz(); if (!h) return;
  const last = (h.hist || []).pop();
  if (last) h.pos = last[0];
  saveHifz(h); closeSheet(); renderHifzCard();
}


/* =========================================================
   📌 أكمل من حيث توقفت (الفضائل وأسماء الله الحسنى)
   يحفظ آخر بطاقة وصل إليها القارئ في كل صفحة، ويعرض عند فتحها
   شريطًا للرجوع إليها في يوم آخر.
   ========================================================= */
function resumeCards(v){ return [...document.querySelectorAll(RESUME_VIEWS[v])]; }
function getResume(v){ try { return JSON.parse(localStorage.getItem("readPos:" + v) || "null"); } catch (e) { return null; } }
function activeResumeView(){
  for (const v in RESUME_VIEWS){
    const el = document.getElementById(v);
    if (el && !el.classList.contains("hidden") && el.style.display !== "none") return v;
  }
  return null;
}
function saveResume(v){
  const cards = resumeCards(v);
  const idx = cards.findIndex(c => c.getBoundingClientRect().bottom > 120);
  if (idx <= 0) return;           // أعلى الصفحة لا يُحفظ حتى لا يضيع الموضع السابق
  const c = cards[idx];
  try {
    localStorage.setItem("readPos:" + v, JSON.stringify({ rid: c.dataset.rid, label: c.dataset.rlabel, idx, total: cards.length, t: Date.now() }));
  } catch (e) {}
}
window.addEventListener("scroll", () => {
  const v = activeResumeView();
  if (!v || resumeArmed !== v) return;
  clearTimeout(resumeTimer);
  resumeTimer = setTimeout(() => saveResume(v), 400);
}, { passive: true });

function showResume(v){
  const page = document.getElementById(v);
  if (!page) return;
  page.querySelector(".resume-bar")?.remove();
  resumeArmed = null;
  setTimeout(() => { if (activeResumeView() === v) resumeArmed = v; }, 900);
  const pos = getResume(v);
  if (!pos || !pos.rid) return;
  const target = page.querySelector('[data-rid="' + ridMove(pos.rid) + '"]');
  if (!target) return;
  const bar = document.createElement("div");
  bar.className = "resume-bar";
  const txt = document.createElement("div");
  txt.className = "resume-txt";
  txt.innerHTML = '<span class="resume-k">توقفت عند:</span> <b></b> <small></small>';
  txt.querySelector("b").textContent = pos.label || "";
  const total = resumeCards(v).length;
  txt.querySelector("small").textContent = "(" + toArabicDigits(pos.idx + 1) + " من " + toArabicDigits(total) + ")";
  const go = document.createElement("button");
  go.className = "mini-btn resume-go";
  go.textContent = "أكمل القراءة";
  go.onclick = () => {
    const top = target.getBoundingClientRect().top + window.scrollY - 70;
    window.scrollTo({ top, behavior: "smooth" });
    target.classList.add("resume-flash");
    setTimeout(() => target.classList.remove("resume-flash"), 2200);
  };
  const x = document.createElement("button");
  x.className = "mini-btn resume-x";
  x.setAttribute("aria-label", "إخفاء");
  x.textContent = "✕";
  x.onclick = () => bar.remove();
  bar.append(txt, go, x);
  const anchor = page.querySelector(".asma-source-note") || page.querySelector("h2");
  anchor.after(bar);
}


/* =========================================================
   🛡️ حماية الملفات المحفوظة والبيانات
   1) طلب «تخزين دائم» حتى لا يحذف المتصفح الملفات عند امتلاء الجهاز.
   2) إن كان المستخدم قد حفظ المصحف كاملًا ثم حذف الجهاز بعضه،
      تُستعاد الملفات الناقصة فقط تلقائيًا عند توفر الإنترنت.
   3) نسخة احتياطية للمفضلة والختمة والإعدادات في ملف.
   ========================================================= */
function requestPersistentStorage(){
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {}
}
function showToast(msg){
  const t = document.createElement("div");
  t.className = "app-toast";
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 4500);
}
async function autoRepairOffline(){
  if (localStorage.getItem("offlineFull") !== "1" || !navigator.onLine || mushafDownloading) return;
  if (navigator.connection && navigator.connection.saveData) return;
  const n = await countCachedMushaf();
  if (!n || (n.pages >= MUSHAF_PAGES && n.tafsir >= 114)) return;
  await downloadMushaf();                       // يجلب الناقص فقط
  const m = await countCachedMushaf();
  if (m && m.pages >= MUSHAF_PAGES && m.tafsir >= 114) showToast("تمت استعادة ملفات المصحف المحفوظة على جهازك.");
}
window.addEventListener("load", () => {
  requestPersistentStorage();
  if (window.__storageBlocked) setTimeout(() => showToast(tr("المتصفح يمنع حفظ بيانات هذا الموقع، فلن تُحفظ المفضلة والختمة والإعدادات. اسمح بحفظ بيانات الموقع من إعدادات المتصفح.")), 1200);
  try {
    const mm = sessionStorage.getItem("migratedMsg");
    if (mm) {
      sessionStorage.removeItem("migratedMsg");
      setTimeout(() => showToast(tr(mm === "2" ? "تم نقل بياناتك إلى الرابط الجديد. أعد تحميل المصحف للقراءة بدون إنترنت من الإعدادات." : "تم نقل بياناتك إلى الرابط الجديد.")), 800);
    }
  } catch (e) {}
  setTimeout(autoRepairOffline, 6000);
});
window.addEventListener("online", () => setTimeout(autoRepairOffline, 3000));

const BACKUP_SKIP = /^(offlineFull)$/;
function exportBackup(){
  const data = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!BACKUP_SKIP.test(k)) data[k] = localStorage.getItem(k);
  }
  const blob = new Blob([JSON.stringify({ app: "quran-app", v: 1, date: new Date().toISOString(), data }, null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "quran-app-backup-" + new Date().toISOString().slice(0, 10) + ".json";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  try { localStorage.setItem("lastBackupAt", String(Date.now())); } catch (e) {}
  renderBackupInfo();
  showToast("تم حفظ النسخة الاحتياطية في ملف على جهازك.");
}
/* تاريخ آخر نسخة احتياطية، وإشارة هادئة إذا مرّ شهر (داخل الإعدادات فقط، بلا تنبيهات) */
function renderBackupInfo(){
  const el = document.getElementById("backupInfo"); if (!el) return;
  const keys = ["khatma", "tadabbur", "hifzPlan", "hifzSurahs", "tadNotes", "favorites", "mushafMarks", "customZikr"];
  const hasData = keys.some(k => { const v = localStorage.getItem(k); return v && v !== "[]" && v !== "{}" && v !== "null"; });
  const last = parseInt(localStorage.getItem("lastBackupAt") || "0", 10);
  el.classList.remove("warn");
  if (!last) {
    el.textContent = hasData ? "لم تحفظ نسخة احتياطية بعد." : "";
    if (hasData) el.classList.add("warn");
    return;
  }
  const d = new Date(last), days = Math.floor((Date.now() - last) / 86400000);
  el.textContent = "آخر نسخة: " + toArabicDigits(d.getDate() + "/" + (d.getMonth() + 1) + "/" + d.getFullYear())
    + (days > 30 && hasData ? " · مرّ أكثر من شهر، ويُستحسن حفظ نسخة جديدة." : "");
  if (days > 30 && hasData) el.classList.add("warn");
}
function importBackup(input){
  const f = input.files && input.files[0];
  if (!f) return;
  if (f.size > 5 * 1024 * 1024) { appAlert("الملف غير صالح. اختر ملف النسخة الاحتياطية الذي حفظته من التطبيق."); input.value = ""; return; }
  const r = new FileReader();
  r.onload = () => {
    try {
      const j = JSON.parse(r.result);
      if (!j || j.app !== "quran-app" || typeof j.data !== "object") throw 0;
      // حماية الاسترجاع: مفاتيح بأسماء سليمة فقط، وقيم نصية بلا وسوم HTML، وحجم معقول
      const entries = Object.entries(j.data).filter(([k, v]) =>
        /^[A-Za-z][A-Za-z0-9_.:-]{0,63}$/.test(k) && typeof v === "string" && v.length < 2000000 && !BACKUP_SKIP.test(k));
      if (!entries.length) throw 0;
      appDialog("سيتم استرجاع المفضلة والختمة والإعدادات من الملف. هل تريد المتابعة؟", { yes: "استرجاع", onYes: () => {
        entries.forEach(([k, v]) => localStorage.setItem(k, v.replace(/[<>]/g, "")));
        appAlert("تم الاسترجاع بنجاح، وسيُعاد تحميل التطبيق.", () => location.reload());
      } });
    } catch (e) { appAlert("الملف غير صالح. اختر ملف النسخة الاحتياطية الذي حفظته من التطبيق."); }
    input.value = "";
  };
  r.readAsText(f);
}


/* =========================================================
   🌟 حديث اليوم (يتغير يوميًا من أحاديث الفضائل)
   ========================================================= */
function allFadailItems(){
  const out = [];
  if (typeof fadail === "undefined") return out;
  const cats = Object.keys(HPAGES).flatMap(k => { const P = HPAGES[k], D = P.data(); return P.order.map(id => D.find(c => c.id === id)).filter(Boolean); });
  cats.forEach(c => c.items.forEach(it => out.push({ cat: c.title, cid: c.id, ...it })));
  return out;
}
/* اليوم يبدأ مع صلاة الفجر: قبل الفجر يبقى حديث الأمس */
function fajrMinutes(){
  const p = getCachedPrayers();
  if (p && p.Fajr) { const [h, m] = String(p.Fajr).split(":").map(Number); if (!isNaN(h)) return h * 60 + (m || 0); }
  return 5 * 60; // تقدير إن لم تُحفظ المواقيت بعد
}
function hadithDayNumber(){
  const d = new Date();
  const mins = d.getHours() * 60 + d.getMinutes();
  let day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  if (mins < fajrMinutes()) day -= 1;
  return day;
}
function dailyHadithIndex(n){
  const day = hadithDayNumber();
  return ((day * 37) % n + n) % n; // خطوة ثابتة تنقّل بين الأقسام
}
/* أحاديث تبقى في «أحاديث من الصحيحين» ولا تظهر في «حديث نبوي» بالصفحة الرئيسية */
const DAILY_SKIP = ["مسلم (1742)", "مسلم (3005)", "مسلم (2203)", "البخاري (3616)", "مسلم (2444)", "البخاري (4449)", "مسلم (963)", "البخاري (1284)", "مسلم (975)", "مسلم (899)", "مسلم (2055)", "البخاري (2049)", "مسلم (2718)", "البخاري (6361)", "مسلم (1967)", "البخاري (846)", "البخاري (2993)", "البخاري (1797)", "مسلم (1150)", "مسلم (920)", "مسلم (1434)", "البخاري (142)", "البخاري (5891)", "مسلم (2263)", "البخاري (6258)", "مسلم (3000)", "البخاري (141)", "البخاري (5671)", "مسلم (918)", "البخاري (3303)", "مسلم (1006)", "البخاري (1283)", "البخاري (6030)", "البخاري (3493)", "البخاري (5688)", "مسلم (1648)", "البخاري (7072)", "البخاري (6767)", "البخاري (6810)", "البخاري (1237)"];
/* v213: home:0 في البيانات = لا يظهر في الصفحة الرئيسية */
const dailySkipped = x => !!x && (x.home === 0 || DAILY_SKIP.some(r => String(x.ref || "").includes(r)));
function renderDailyHadith(){
  const box = document.getElementById("dailyHadith");
  if (!box) return;
  const items = allFadailItems();
  if (!items.length) { box.classList.add("hidden"); return; }
  // الأيام العادية: بدون أحاديث المواسم (الجمعة، رمضان، الاعتكاف، شوال، عرفة، عاشوراء، المحرم، العشر، التشريق)
  const SEASONAL = { siyam: ["(760)", "(1164)", "(1162)", "(1163)", "(1950)", "(2026)", "(759)", "(1901)", "(2017)", "(1079)", "(1174)"], hajj: ["(1348)", "(969)", "(1141)"] };
  // حديث اليوم للفضائل والأجر والتوحيد والصلاة والآداب والمنهيات؛ الصيام والحج والجمعة في أيامها، وأدعية المواقف تبقى في صفحاتها
  const DAILY_CATS = ["iman", "quran", "tahara", "salah", "sadaqa", "dhikr", "duaa", "shamail", "mahasin", "muamalat", "yawmi", "all"];

  const normal = items.filter(x => DAILY_CATS.includes(x.cid) && !(SEASONAL[x.cid] || []).some(r => x.ref.includes(r)) && !dailySkipped(x));
  const nk = normalDayNumber(hadithDayNumber()), nn = normal.length;
  const it = themedDailyHadith() || normal[(((nk % nn) + nn) % nn) * dailyStep(nn) % nn];
  box.innerHTML = "";
  const head = document.createElement("div");
  head.className = "daily-head";
  head.innerHTML = '<span>📜 حديث نبوي</span>';
  const t = document.createElement("div");
  t.className = "hadith-text daily-text";
  t.textContent = it.text;
  const r = document.createElement("div");
  r.className = "hadith-source";
  r.textContent = it.ref;
  const tools = document.createElement("div");
  tools.className = "card-tools";
  const more = document.createElement("button");
  more.className = "mini-btn"; more.textContent = "📖 اقرأ كاملًا";
  more.onclick = () => openDailyHadith(it);
  const sh = document.createElement("button");
  sh.className = "mini-btn"; sh.textContent = "📋 نسخ / مشاركة";
  sh.onclick = () => handleDuaCopy(it.text + "\n\n" + it.ref, "حديث نبوي");
  tools.append(more, sh, makeImgBtn({ kind: "hadith", head: "حديث نبوي", text: it.text, source: it.ref }), makeStar({ text: it.text, source: it.ref, type: "حديث" + (it.cat ? " · " + it.cat : "") }));
  box.append(head, t, r, tools);
  t.onclick = () => openDailyHadith(it);
}
let _hadithDay = null;
setInterval(() => {
  const d = hadithDayNumber();
  if (_hadithDay !== null && d !== _hadithDay && isHomeActive) { try { renderDailyHadith(); } catch (e) {} }
  _hadithDay = d;
}, 60000);
function openDailyHadith(it){
  const wrap = document.createElement("div");
  const t = document.createElement("div");
  t.className = "hadith-text"; t.textContent = it.text;
  const r = document.createElement("div");
  r.className = "hadith-source"; r.textContent = it.ref;
  wrap.append(t);
  { const tr0 = enHadithByText(it.text); if (tr0) wrap.appendChild(enBlock(tr0[0], EN_SRC[tr0[2]], tr0[1] === 1)); }
  wrap.append(r);
  if (it.full) wrap.appendChild(fullHadithToggle(it));
  openSheet("📜 حديث نبوي", wrap);
}

/* =========================================================
   📊 ملخص الأسبوع (صفحات المصحف، الأذكار المكتملة، التسبيح)
   ========================================================= */
function getActLog(){
  return lsJSON("actLog", {}, isObj);
}
function logActivity(type, val){
  try {
    const log = getActLog();
    const k = localDayKey();
    const day = log[k] || (log[k] = {});
    const arr = day[type] || (day[type] = []);
    if (!arr.includes(val)) arr.push(val);
    const keys = Object.keys(log).sort();
    while (keys.length > 60) delete log[keys.shift()];
    localStorage.setItem("actLog", JSON.stringify(log));
  } catch (e) {}
}
function weekStats(){
  const log = getActLog();
  const hist = (typeof getHistory === "function") ? getHistory() : {};
  const pages = new Set();
  let azkar = 0, tasb = 0, days = 0;
  for (let i = 0; i < 7; i++){
    const k = dayKeyOffset(i).toLocaleDateString("en-CA");
    const d = log[k] || {};
    (d.p || []).forEach(p => pages.add(p));
    azkar += (d.a || []).length;
    tasb += hist[k] || 0;
    if ((d.p && d.p.length) || (d.a && d.a.length) || hist[k]) days++;
  }
  return { pages: pages.size, azkar, tasb, days };
}
function renderWeekCard(){
  const box = document.getElementById("weekCard");
  if (!box) return;
  const st = weekStats();
  const cell = (ic, n, label) => '<div class="wk-cell"><span class="wk-ic">' + ic + '</span><strong>' + toArabicDigits(n) + '</strong><small>' + label + '</small></div>';
  box.innerHTML = '<div class="wk-head"><span>📊 ملخص الأسبوع</span><small>آخر ٧ أيام</small></div>' +
    '<div class="wk-grid">' +
      cell("📖", st.pages, "صفحات المصحف") +
      cell("🌅", st.azkar, "أذكار مكتملة") +
      cell("📿", st.tasb, "تسبيحة") +
      cell("📅", st.days, "أيام نشاط") +
    '</div>' +
    (st.days ? "" : '<div class="wk-empty">ابدأ اليوم بصفحة من المصحف أو أذكار الصباح، وسيظهر تقدّمك هنا.</div>');
}

/* =========================================================
   📤 مشاركة التطبيق
   ========================================================= */
function shareApp(){
  // «?s=app» يجعل واتساب وتيليجرام يجلبان معاينة الرابط الحالية بدل نسخة قديمة محفوظة عندهم
  const url = location.origin + location.pathname.replace(/index\.html$/, "") + "?s=app4";
  const text = "تطبيق «القرآن الكريم والسنة النبوية»: المصحف الشريف مع التلاوة والتفسير، والأذكار والأدعية، وأحاديث نبوية من صحيحي البخاري ومسلم، ويعمل دون إنترنت.";
  if (navigator.share) {
    navigator.share({ title: "القرآن الكريم والسنة النبوية", text, url }).catch(err => {
      if (err && err.name !== "AbortError") copyToClipboard(text + "\n" + url);
    });
  } else {
    copyToClipboard(text + "\n" + url);
  }
}

try { renderDailyHadith(); renderResumeCard(); renderInstallCard(); } catch (e) {}
// اتجاهات البوصلة في الواجهة الإنجليزية
try { if (typeof currentLang === "function" && currentLang() === "en") { const M = { "ش": "N", "ج": "S", "ق": "E", "غ": "W" };
  document.querySelectorAll("#qiblaDial text").forEach(t => { const v = t.textContent.trim(); if (M[v]) t.textContent = M[v]; }); } } catch (e) {}
// تحميل حصن المسلم في الخلفية بعد فتح التطبيق بقليل (لا يؤخّر الفتح)
window.addEventListener("load", () => setTimeout(() => {
  const go = () => ensureHisn().catch(() => {});
  if ("requestIdleCallback" in window) requestIdleCallback(go, { timeout: 4000 }); else go();
}, 2500));


/* =========================================================
   🗓️ التاريخ الهجري والمناسبات + تذكير الكهف والملك
   ========================================================= */
function hijriLabel(d){
  try {
    const en = calLocale() === "en";
    const wd = (en ? G_WD_EN : G_WD_AR)[new Date(d).getDay()];
    return (en ? wd + ", " : wd + "، ") + hijriString(d);
  } catch (e) { return ""; }
}
/* =========================================================
   🔔 التذكيرات: العنوان وأول الحديث في الشريط، والحديث كاملًا في نافذة
   ========================================================= */
function remItem(cat, ref){
  if (typeof fadail === "undefined") return null;
  cat = FADAIL_ALIAS[cat] || cat;
  const sec = hsecById(cat);
  const [r0, need] = String(ref).split("|"); // «(1162)|الاثنين»: الرقم وكلمة من النص عند تكرار الرقم
  const it = sec && sec.items.find(x => x.ref.includes(r0) && (!need || x.text.includes(need)));
  return it ? { cat: sec.title, cid: cat, ...it } : null;
}
function remExcerpt(it, from, n, enFrom){
  n = n || 58;
  if (currentLang() === "en") {
    const v = enForText(it.text); if (!v) return "";
    let e = String(v[0]).split("\n")[0].replace(/^Narrated [^:]{1,80}:\s*/, "");
    const ef = enFrom ? e.indexOf(enFrom) : -1;
    if (ef >= 0) e = e.slice(ef);
    const q = ef >= 0 ? null : e.match(/\b(?:said|saying|says)\b[,.:]?\s*["“]?/);
    if (q && q.index < 140) e = e.slice(q.index + q[0].length);
    e = e.replace(/^["“'‘\s]+/, ""); e = e.charAt(0).toUpperCase() + e.slice(1);
    e = "“" + e.replace(/["”]\.?$/, "");
    return e.length > n + 10 ? e.slice(0, e.lastIndexOf(" ", n + 10)).replace(/[,;:\s]+$/, "") + "…”" : e + "”";
  }
  let m = it.text;
  const k = from ? m.indexOf(from) : m.indexOf("«");
  if (k >= 0) m = m.slice(k);
  if (from && m[0] !== "«") m = "«" + m;
  m = m.replace(/\.$/, "");
  if (from && m.indexOf("»") < 0 && m.length <= n + 8) m += "»";
  const close = m.indexOf("»");
  if (close > 14 && close < m.length - 2 && close <= n + 8) m = m.slice(0, close + 1); // أول جملة كاملة بين القوسين
  else if (m.length > n + 8) m = m.slice(0, m.lastIndexOf(" ", n)).replace(/[،؛:\s]+$/, "") + "…»";
  return m;
}
function openReminderHadith(cat, ref, title){
  const it = remItem(cat, ref);
  if (!it) { navigate("fadail-" + cat); return; }
  const wrap = document.createElement("div");
  wrap.className = "rem-sheet";
  const t = document.createElement("div"); t.className = "hadith-text"; t.textContent = it.text;
  const r = document.createElement("div"); r.className = "hadith-source"; r.textContent = it.ref;
  wrap.append(t, r);
  { const tr0 = enHadithByText(it.text); if (tr0) wrap.appendChild(enBlock(tr0[0], EN_SRC[tr0[2]], tr0[1] === 1)); }
  if (it.full) wrap.appendChild(fullHadithToggle(it));
  const tools = document.createElement("div"); tools.className = "card-tools";
  const sh = document.createElement("button"); sh.type = "button"; sh.className = "mini-btn"; sh.textContent = "📋 نسخ / مشاركة";
  sh.onclick = () => handleDuaCopy(it.text + "\n\n" + it.ref, "حديث نبوي");
  tools.append(sh, makeImgBtn({ kind: "hadith", head: "حديث نبوي", text: it.text, source: it.ref }), makeStar({ text: it.text, source: it.ref, type: "حديث · " + it.cat }));
  wrap.appendChild(tools);
  openSheet(typeof tr === "function" ? tr(title) : title, wrap);
}
/* تذكير مرتبط بحديث: يُكمل العنوان بأول الحديث ويفتح الحديث كاملًا عند الضغط */
function remH(o, cat, ref, from, enFrom){
  const it = remItem(cat, ref);
  if (!it) return o;
  let ex = remExcerpt(it, from, 0, enFrom);
  if (o.cut) { // قصّ المقتطف عند أول جملة تامة، مثل: «أفضل الصيام بعد رمضان شهر الله المحرم…»
    const en = currentLang() === "en", w = en ? o.cut[1] : o.cut[0];
    const full = remExcerpt(it, from, 400, enFrom), k = w ? full.indexOf(w) : -1;
    if (k > 0) ex = full.slice(0, k).replace(/[،,;:\s]+$/, "") + (en ? "…”" : "…»");
  }
  const { cut, ...rest } = o;
  return { ...rest, s: ex, sRaw: true, go: () => openReminderHadith(cat, ref, o.t) };
}
function occasionsFor(now){
  const list = [];
  const h = now.getHours(), w = now.getDay();
  const tmr = new Date(now); tmr.setDate(now.getDate() + 1);
  const H = hijriNum(now), T = hijriNum(tmr);
  const siyam = () => navigate("fadail-siyam");
  const noFast = x => x && ((x.m === 10 && x.d === 1) || (x.m === 12 && x.d >= 10 && x.d <= 13));
  // pr: 0 وقت قائم الآن، 1 خاص باليوم، 2 الباقي — c: لون البطاقة
  // الثلث الأخير من الليل (من المغرب إلى الفجر)
  let inLastThird = false;
  try {
    const P = dayPrayerMins(), mins = h * 60 + now.getMinutes();
    const night = (P.Fajr + 1440 - P.Maghrib) % 1440, start = (P.Fajr - Math.round(night / 3) + 1440) % 1440;
    const inLast = start < P.Fajr ? (mins >= start && mins < P.Fajr) : (mins >= start || mins < P.Fajr);
    inLastThird = inLast;
    if (inLast) list.push(remH({ ic:"evening", t:"الثلث الأخير من الليل وصلاة الوتر", c:"purple", pr: 0 }, "duaa", "(1145)"));
  } catch (e) {}
  // الجمعة وليلتها: بطاقة واحدة تجمع كل ما يتعلق بها
  // من مغرب الخميس إلى مغرب الجمعة
  let friOn = false;
  try { const P = dayPrayerMins(), mins = h * 60 + now.getMinutes(); friOn = (w === 4 && mins >= P.Maghrib) || (w === 5 && mins < P.Maghrib); } catch (e) { friOn = w === 5 || (w === 4 && h >= 18); }
  if (friOn) list.push({ ic:"prayer", t: w === 5 ? "يوم الجمعة" : "ليلة الجمعة", s:"قراءة سورة الكهف، والإكثار من الصلاة على النبي ﷺ والدعاء", c:"teal", pr: 1, wide: true, go: () => openFridaySheet(w === 5) });
  // صلوات النافلة في أوقاتها (روابط لأحاديث الصحيحين في قسم الصلاة)
  try {
    const P = dayPrayerMins(), mins = h * 60 + now.getMinutes();
    const pc = getCachedPrayers() || {}, sr = pc.Sunrise ? toMinutes(pc.Sunrise) : NaN;
    const sunrise = isNaN(sr) ? P.Fajr + 90 : sr;
    if (mins >= sunrise + 15 && mins < P.Dhuhr - 10) list.push(remH({ ic:"sun", t:"صلاة الضحى", c:"amber" }, "salah", "(720)", "ويجزئ", "two rak"));
    if (mins >= P.Dhuhr + 5 && mins < P.Asr) list.push(remH({ ic:"prayer", t:"السنن الرواتب: ١٢ ركعة في اليوم", c:"teal" }, "salah", "(728)"));
    if ((mins >= P.Isha + 10 || mins < P.Fajr) && !inLastThird) list.push(remH({ ic:"star", t:"صلاة الوتر", c:"blue" }, "salah", "(751)"));
  } catch (e) {}
  if (H) {
    if (H.m === 9) { // رمضان: نص حسب وقت اليوم، وكله من الصحيحين
      const P = dayPrayerMins(), mins = h * 60 + now.getMinutes();
      if (mins >= P.Fajr - 60 && mins < P.Fajr) list.push(remH({ ic:"sun", t:"السحور", c:"teal", pr: 1 }, "siyam", "(1923)"));
      else if (mins >= P.Fajr && mins < P.Asr) list.push(remH({ ic:"evening", t:"رمضان", c:"teal", pr: 1 }, "siyam", "(760)"));
      else if (mins >= P.Maghrib - 30 && mins < P.Maghrib) list.push(H.d % 2
        ? remH({ ic:"evening", t:"تعجيل الفطر", c:"amber", pr: 1 }, "siyam", "(1957)")
        : remH({ ic:"evening", t:"فرحة الصائم", c:"amber", pr: 1, cut:["، وإذا لقي", ", and the other"] }, "siyam", "(1904)", "للصائم فرحتان", "There are two pleasures"));
      else if ((H.d >= 21 && mins < P.Fajr - 60) || (H.d >= 20 && mins >= P.Maghrib && !(T && T.m === 10))) list.push(remH({ ic:"star", t:"العشر الأواخر", c:"purple", pr: 1 }, "siyam", "(2017)"));
    }
    if (H.m === 10 && H.d === 1) list.push({ ic:"party-popper", t:"عيد الفطر مبارك", s:"تقبّل الله منا ومنكم", c:"amber", pr: 1, go: () => openReminderHadith("dhikr", "(2137)", "عيد الفطر مبارك") });
    const mornOnly = (() => { const P = dayPrayerMins(), mins = h * 60 + now.getMinutes(); return mins >= P.Fajr && mins < P.Dhuhr; })(); // تذكيرات الشهور: من الفجر إلى الظهر
    if (H.m === 10 && H.d >= 2 && mornOnly) list.push({ ic:"sprout", t:"ست من شوال", s:"صيام التطوع", c:"teal", go: () => openReminderHadith("siyam", "(1164)", "ست من شوال") });
    if (H.m === 1 && H.d !== 9 && H.d !== 10 && mornOnly) list.push(remH({ ic:"leaf", t:"شهر الله المحرم", c:"teal", cut:["، وأفضل الصلاة", ", and the most"] }, "siyam", "(1163)"));
    if (H.m === 8 && H.d <= 28 && mornOnly) list.push(remH({ ic:"leaf", t:"شهر شعبان", c:"teal" }, "siyam", "(1969)", "وما رأيته", "did not see him fasting"));
    if ((H.d === 1 || H.d === 12 || H.d === 22) && H.m !== 9 && !noFast(H) && mornOnly) list.push(remH({ ic:"leaf", t:"صيام ثلاثة أيام من الشهر", c:"blue", cut:["، وركعتي", "; (2)"] }, "siyam", "(1981)"));
    const arafahOver = (() => { try { return H.m === 12 && H.d === 9 && h * 60 + now.getMinutes() >= dayPrayerMins().Maghrib; } catch (e) { return false; } })(); // يوم عرفة ينتهي بالمغرب
    if (H.m === 12 && H.d <= 9 && !arafahOver) list.push({ ic:"sparkles", t: H.d === 9 ? "يوم عرفة" : "عشر ذي الحجة", s: H.d === 8 ? "غدًا يوم عرفة: صيامه والإكثار من الدعاء" : H.d === 9 ? "صيامه، والإكثار من الدعاء والذكر" : "فضل العمل الصالح والذكر، وصيام يوم عرفة", c:"amber", pr: 1, wide: true, go: () => openSeasonSheet("dhulhijja", H) });
    if (H.m === 12 && H.d === 10) list.push({ ic:"party-popper", t:"عيد الأضحى مبارك", s:"تقبّل الله منا ومنكم", c:"amber", pr: 1, go: () => openReminderHadith("dhikr", "(2137)", "عيد الأضحى مبارك") });
    if (H.m === 12 && H.d >= 11 && H.d <= 13) list.push(remH({ ic:"prayer", t:"أيام التشريق", c:"teal", pr: 1 }, "hajj", "(1141)"));
  }
  // صيام التطوع: التذكير من فجر اليوم السابق إلى فجر يوم الصيام
  try {
    const P = dayPrayerMins(), mins = h * 60 + now.getMinutes();
    const eff = new Date(now); if (mins < P.Fajr) eff.setDate(eff.getDate() - 1);
    const F = new Date(eff.getFullYear(), eff.getMonth(), eff.getDate() + 1, 12);
    const HF = hijriNum(F), fw = F.getDay();
    if (HF && HF.m !== 9 && !noFast(HF)) {
      // الإثنين: مسلم (1162) — وقبل رمضان بيوم أو يومين لمن اعتاد صيامه فقط: البخاري (1914) ومسلم (1082)
      let t = "", s = "يُسنّ صيامه", c = "teal", ref = "(1162)|الاثنين", ttl = "صيام يوم الإثنين";
      if (fw === 1) t = "غدًا الإثنين";
      if (t && HF.m === 8 && HF.d >= 29) { s = "لمن اعتاد صيامه"; ref = "(1914)"; ttl = "لا يتقدمن أحدكم رمضان"; }
      if (HF.m === 1 && HF.d === 9) { t = "غدًا تاسوعاء"; s = "صيام التطوع"; c = "blue"; ref = "(1134)"; ttl = "تاسوعاء"; }
      if (HF.m === 1 && HF.d === 10) { t = "غدًا عاشوراء"; s = "صيام التطوع"; c = "blue"; ref = "(1162)|عاشوراء"; ttl = "عاشوراء"; }
      if (t) list.push({ ic:"leaf", t, s, c, pr: 1, go: () => openReminderHadith("siyam", ref, ttl) });
    }
  } catch (e) {}
  // ذكر اليوم من أحاديث الصحيحين (يتغيّر كل يوم) — يظهر إذا خلا الشريط، وفي وقتيه الثابتين كل يوم
  let dhikrTime = false, eidNight = false;
  try { // ذكر اليوم ثابت يوميًا: من الفجر إلى الشروق، ومن العصر إلى المغرب (وفي رمضان إلى ما قبل المغرب بنصف ساعة)
    const P = dayPrayerMins(), mins = h * 60 + now.getMinutes();
    const pc = getCachedPrayers() || {}, sr = pc.Sunrise ? toMinutes(pc.Sunrise) : NaN, sunrise = isNaN(sr) ? P.Fajr + 90 : sr;
    dhikrTime = (mins >= P.Fajr && mins < sunrise) || (mins >= P.Asr && mins < P.Maghrib - (H && H.m === 9 ? 30 : 0));
    // ليلة العيدين: من مغرب ليلة العيد إلى شروق يوم العيد — «أحب الكلام إلى الله أربع…» مسلم (2137)
    const isEid = x => x && ((x.m === 10 && x.d === 1) || (x.m === 12 && x.d === 10)); // عيد الفطر وعيد الأضحى
    eidNight = (isEid(T) && mins >= P.Maghrib) || (isEid(H) && mins < sunrise);
    if (eidNight) dhikrTime = true;
  } catch (e) {}
  if (list.length === 0 || dhikrTime) {
    const D = [
      { t:"سبحان الله وبحمده، سبحان الله العظيم", r:"(6406)" },
      { t:"لا حول ولا قوة إلا بالله", r:"(6384)", f:"ألا أدلك", e:"should I not direct you" },
      { t:"أحب الكلام إلى الله", r:"(2137)" },
      { t:"الصلاة على النبي ﷺ", r:"(408)" },
      { t:"سبحان الله وبحمده، مئة مرة", r:"(6405)" },
      { t:"الاستغفار", r:"(6307)" },
      { t:"لا إله إلا الله وحده لا شريك له، مئة مرة", r:"(2691)" },
      { t:"سبحان الله وبحمده، عدد خلقه… ثلاث مرات", r:"(2726)", f:"لقد قلت بعدك", e:"I recited four words" },
      { t:"سيد الاستغفار", r:"(6306)" },
      { t:"التسبيح دبر كل صلاة", r:"(597)", cat:"salah" },
      { t:"سبحان الله، والحمد لله، ولا إله إلا الله، والله أكبر", r:"(2695)" },
      { t:"مئة تسبيحة", r:"(2698)" },
      { t:"التوبة", r:"(2702)", e:"O people" },
      { t:"يقول الله تعالى", r:"(2675)", f:"أنا عند ظن" },
      { t:"فضل ذكر الله", r:"(6407)" }
    ];
    let day = 0; try { day = hadithDayNumber(); } catch (e) {}
    const eid = eidNight || (H && ((H.m === 10 && H.d === 1) || (H.m === 12 && H.d === 10))); // يوم العيد: «أحب الكلام إلى الله أربع…» مسلم (2137)
    const d = eid ? D.find(x => x.r === "(2137)") : D[((day % D.length) + D.length) % D.length];
    list.push(remH({ ic:"tasbeeh", t:d.t, c:"teal" }, d.cat || "dhikr", d.r, d.f, d.e));
  }
  return list.map((o, i) => ({ o, i })).sort((a, b) => ((a.o.pr ?? 2) - (b.o.pr ?? 2)) || a.i - b.i).map(x => x.o);
}
function renderOccasionBar(){
  const box = document.getElementById("occasionBar");
  if (!box) return;
  const now = new Date();
  const label = hijriLabel(now);
  const list = occasionsFor(now);
  box.innerHTML = "";
  const hd = document.getElementById("hdrDate");
  if (hd) hd.textContent = label || "";
  if (list.length){
    // شريط نص متحرك هادئ: يتوقف عند اللمس، والضغط على أي تذكير يفتحه
    const tk = document.createElement("div");
    tk.className = "occ-ticker";
    const track = document.createElement("div");
    track.className = "occ-track";
    const mkSet = () => {
      const g = document.createElement("div");
      g.className = "occ-set";
      list.forEach(o => {
        const b = document.createElement(o.go ? "button" : "span");
        b.className = "occ-tick oc-" + (o.c || "teal");
        b.innerHTML = '<span class="ot-ic">' + icon(o.ic) + '</span><b></b><small></small>';
        b.querySelector("b").textContent = o.t;
        b.querySelector("small").textContent = o.s || "";
        if (o.go) { b.type = "button"; b.onclick = o.go; }
        g.appendChild(b);
      });
      return g;
    };
    track.appendChild(mkSet());
    tk.appendChild(track);
    box.appendChild(tk);
    requestAnimationFrame(() => {
      const set = track.firstChild;
      const w = set.scrollWidth, cw = tk.clientWidth;
      const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
      if ((list.length < 2 && w <= cw - 8) || reduce) { tk.classList.add("static"); return; }
      const copy = mkSet(); copy.setAttribute("aria-hidden", "true");
      copy.querySelectorAll("button").forEach((b, i) => { b.tabIndex = -1; b.onclick = set.children[i].onclick; });
      track.appendChild(copy);
      track.style.setProperty("--dist", (set.getBoundingClientRect().width) + "px");
      track.style.animationDuration = Math.max(12, Math.round(w / 32)) + "s";
      tk.classList.add("moving");
      let rt = null;
      const pause = () => { clearTimeout(rt); tk.classList.add("paused"); };
      const resume = () => { clearTimeout(rt); rt = setTimeout(() => tk.classList.remove("paused"), 2500); };
      tk.addEventListener("pointerdown", pause);
      tk.addEventListener("pointerenter", pause);
      tk.addEventListener("pointerup", resume);
      tk.addEventListener("pointerleave", resume);
      tk.addEventListener("pointercancel", resume);
    });
  }
  box.classList.toggle("hidden", !list.length);
}

/* =========================================================
   🖼️ مشاركة النص كصورة (زخرفة هندسية بلا صور)
   ========================================================= */
function makeImgBtn(dataOrFn){
  const b = document.createElement("button");
  b.className = "mini-btn img-btn";
  b.textContent = (typeof tr === "function" ? tr : x => x)("🖼️ صورة");
  b.setAttribute("aria-label", (typeof tr === "function" ? tr : x => x)("مشاركة كصورة"));
  b.addEventListener("click", e => {
    e.stopPropagation();
    shareCardImage(typeof dataOrFn === "function" ? dataOrFn() : dataOrFn);
  });
  return b;
}
function drawStar8(ctx, cx, cy, r){
  ctx.beginPath();
  for (let i = 0; i < 16; i++){
    const rr = i % 2 ? r * 0.55 : r;
    const a = Math.PI / 8 * i - Math.PI / 2;
    const x = cx + rr * Math.cos(a), y = cy + rr * Math.sin(a);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
}
/* ضبط السطر من الجانبين بتوزيع المسافة الزائدة بالتساوي بين الكلمات */
function justifyLine(ctx, line, right, y, maxW){
  const words = line.split(" ").filter(Boolean);
  const widths = words.map(w => ctx.measureText(w).width);
  const total = widths.reduce((a, b) => a + b, 0);
  const space = ctx.measureText(" ").width;
  const gap = words.length > 1 ? (maxW - total) / (words.length - 1) : 0;
  if (words.length < 3 || gap > space * 3.2) { ctx.fillText(line, right, y); return; }   // تجنّب الفراغات الكبيرة
  const align = ctx.textAlign;
  ctx.textAlign = "right";
  let x = right;
  words.forEach((w, i) => { ctx.fillText(w, x, y); x -= widths[i] + gap; });
  ctx.textAlign = align;
}
function roundRect(ctx, x, y, w, h, r){
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
/* خلفيات صور المشاركة: فاتحة وغامقة، يختارها المستخدم وتُحفظ */
const SHARE_PALS = [
  { id: "pearl", n: "لؤلؤي",  a: "#fbfaf7", b: "#ebe6dc", t: "#6b5a3a", f: "#7d6e55", p: "rgba(160,140,100,.08)" },
  { id: "white", n: "أبيض",   a: "#ffffff", b: "#f3f4f6", t: "#0f766e", f: "#475569", p: "rgba(15,118,110,.05)" },
  { id: "ivory", n: "عاجي",   a: "#fdf8ec", b: "#f3e9cf", t: "#80601c", f: "#7a6a45", p: "rgba(128,96,28,.07)" },
  { id: "silver",n: "فضي",    a: "#f4f5f7", b: "#dfe3e8", t: "#334155", f: "#4b5563", p: "rgba(51,65,85,.07)" },
  { id: "mint",  n: "نعناعي", a: "#e8f5ef", b: "#cfe9dd", t: "#0f5b45", f: "#2f6b58", p: "rgba(15,91,69,.07)" },
  { id: "sand",  n: "رملي",   a: "#faf3e6", b: "#ecdcc0", t: "#7a5a1e", f: "#7a6440", p: "rgba(122,90,30,.07)" },
  { id: "sky",   n: "سماوي",  a: "#eaf2fb", b: "#d3e3f4", t: "#1f4e79", f: "#3a5f82", p: "rgba(31,78,121,.07)" },
  { id: "lav",   n: "خزامى",  a: "#f3effa", b: "#e1d8f0", t: "#4c3d7a", f: "#5e5287", p: "rgba(76,61,122,.07)" },
  { id: "sage",  n: "مريمية", a: "#eef2e8", b: "#d9e2cd", t: "#45573a", f: "#55664a", p: "rgba(69,87,58,.08)" },
  { id: "rose",  n: "وردي",   a: "#fbf0ee", b: "#f0dcd7", t: "#8a3f37", f: "#7d524c", p: "rgba(138,63,55,.06)" },
  { id: "emer",  n: "زمردي",  a: "#0f766e", b: "#064e3b", t: "#fde68a", dark: 1 },
  { id: "navy",  n: "كحلي",   a: "#1e3a5f", b: "#0f1f38", t: "#fcd34d", dark: 1 },
  { id: "olive", n: "زيتوني", a: "#5b6b4e", b: "#36412d", t: "#fef3c7", dark: 1 },
  { id: "brown", n: "بني",    a: "#7a4b3a", b: "#4a2c22", t: "#fde7c4", dark: 1 },
  { id: "plum",  n: "بنفسجي", a: "#4c4473", b: "#2c2747", t: "#f5d0fe", dark: 1 },
  { id: "teal",  n: "فيروزي", a: "#155e75", b: "#0b3a49", t: "#a5f3fc", dark: 1 }
];
function sharePalChoice(){
  let id = "auto"; try { id = localStorage.getItem("sharePalId") || "auto"; } catch (e) {}
  if (id !== "auto") { const p = SHARE_PALS.find(x => x.id === id); if (p) return p; }
  let i = 0; try { i = (+localStorage.getItem("sharePal") || 0); } catch (e) {}
  const light = SHARE_PALS.filter(x => !x.dark);
  return light[i % light.length];
}
/* عناوين وتوثيق صور المشاركة */
const HISN_BOOK = "من كتاب «حصن المسلم من أذكار الكتاب والسنة» للشيخ سعيد بن علي بن وهف القحطاني";
const ASMA2_BOOK = "من كتاب «أسماء الله الحسنى» للشيخ محمد مصطفى";
function shareCardMeta(o){
  const h = String(o.head || "");
  if (/^(من )?حصن المسلم/.test(h)) {
    const t = h.split(" · ")[1];
    return { ...o, kind: "dua", head: t || "حصن المسلم", source: HISN_BOOK };
  }
  if (/جوامع الدعاء/.test(h)) return { ...o, kind: "dua", head: "دعاء" };
  if (/^حديث/.test(h)) return { ...o, kind: "hadith", head: "حديث نبوي" };
  if (o.kind === "asma" && /محمد مصطفى/.test(o.source || "")) return { ...o, source: ASMA2_BOOK };
  // أدعية القرآن: «سورة البقرة: ٢٠١»
  const m = o.quran && String(o.source || "").match(/^(سورة\s+[^،]+)،\s*(?:الآية|الآيات)\s+(.+)$/);
  if (m) return { ...o, source: m[1] + ": " + m[2] };
  return o;
}
async function shareCardImage(o){
  if (!String(o.text || "").trim()) return;
  o = shareCardMeta(o);
  if (!o.en) { try { const t = enForText(o.text); if (t) o = { ...o, en: t[0], enSrc: t[1], enFull: t[2] || false }; } catch (e) {} }
  const wrap = document.createElement("div");
  wrap.className = "share-pick";
  wrap.innerHTML = '<div class="sp-prev"><img alt="معاينة الصورة"></div>'
    + '<div class="sp-tools"><div class="sp-seg" role="group" aria-label="مقاس الصورة"><button type="button" data-sz="auto">تلقائي</button><button type="button" data-sz="square">مربع</button><button type="button" data-sz="story">طولي (ستوري)</button></div>'
    + (o.fadlOpt ? '<button type="button" class="sp-fadl" aria-pressed="false">＋ الفضل</button>' : '')
    + '<div class="sp-fs" role="group" aria-label="حجم الخط"><button type="button" data-fs="-1" aria-label="تصغير الخط">أصغر</button><button type="button" data-fs="1" aria-label="تكبير الخط">أكبر</button></div></div>'
    + '<div class="sp-note" hidden>صُغّر الخط تلقائيًا ليتسع النص في هذا المقاس</div><div class="sp-lbl">اختر الخلفية</div><div class="sp-row" data-k="auto"></div><div class="sp-row" data-k="light"></div><div class="sp-row" data-k="dark"></div><div class="sp-acts"><button type="button" class="sp-save">⬇ حفظ الصورة</button><button type="button" class="sp-go">مشاركة الصورة</button></div>';
  const img = wrap.querySelector("img");
  let cur = sharePalChoice(), sel = (() => { try { return localStorage.getItem("sharePalId") || "auto"; } catch (e) { return "auto"; } })();
  let canvas = null;
  let size = (() => { try { return localStorage.getItem("shareSize") || "auto"; } catch (e) { return "auto"; } })();
  let fsScale = (() => { try { return +localStorage.getItem("shareFs") || 1; } catch (e) { return 1; } })();
  const note = wrap.querySelector(".sp-note");
  let withFadl = false;
  const fb = wrap.querySelector(".sp-fadl");
  if (fb) fb.onclick = () => {
    withFadl = !withFadl;
    fb.classList.toggle("on", withFadl); fb.setAttribute("aria-pressed", String(withFadl));
    fb.textContent = withFadl ? "✓ الفضل" : "＋ الفضل";
    draw();
  };
  const syncTools = () => {
    wrap.querySelectorAll("[data-sz]").forEach(b => b.classList.toggle("on", b.dataset.sz === size));
    wrap.querySelector('[data-fs="-1"]').disabled = fsScale <= 0.8;
    wrap.querySelector('[data-fs="1"]').disabled = fsScale >= 1.4;
  };
  const draw = async () => {
    // مع الفضل: التوثيق كله تحت الفضل مرة واحدة.
    // إن كان حديث الفضل من مصادر الذكر نفسه يكفي مصدر الفضل، وإلا يُذكر مصدر الذكر ثم مصدر الفضل
    let fadl = null;
    if (withFadl && o.fadlOpt) {
      const nums = t => String(t || "").match(/\d+/g) || [];
      const fs = nums(o.fadlOpt[1]);
      const same = !o.source || nums(o.source).some(n => fs.includes(n));
      fadl = [o.fadlOpt[0], same ? o.fadlOpt[1] : "الذكر: " + o.source + "\nالفضل: " + o.fadlOpt[1]];
    }
    canvas = await renderShareCanvas({ ...o, source: fadl ? "" : o.source, pal: cur, size, fsScale, fadl });
    img.src = canvas.toDataURL("image/jpeg", .85);
    note.hidden = !canvas._shrunk;
    note.textContent = size === "square" ? "النص طويل على المربع فصُغّر الخط، والمقاس الطولي أوضح له" : "صُغّر الخط تلقائيًا ليتسع النص في هذا المقاس";
    syncTools();
  };
  wrap.querySelectorAll("[data-sz]").forEach(b => b.onclick = () => { size = b.dataset.sz; try { localStorage.setItem("shareSize", size); } catch (e) {} draw(); });
  wrap.querySelectorAll("[data-fs]").forEach(b => b.onclick = () => {
    fsScale = Math.round(Math.min(1.4, Math.max(0.8, fsScale + 0.1 * +b.dataset.fs)) * 10) / 10;
    try { localStorage.setItem("shareFs", String(fsScale)); } catch (e) {}
    draw();
  });
  const mk = (id, label, bg, fg) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "sp-sw" + (sel === id ? " on" : "");
    b.style.background = bg; if (fg) b.style.color = fg; b.textContent = label;
    b.onclick = async () => {
      sel = id; try { localStorage.setItem("sharePalId", id); } catch (e) {}
      wrap.querySelectorAll(".sp-sw").forEach(x => x.classList.remove("on")); b.classList.add("on");
      cur = id === "auto" ? sharePalChoice() : SHARE_PALS.find(x => x.id === id);
      await draw();
    };
    return b;
  };
  wrap.querySelector('[data-k="auto"]').appendChild(mk("auto", "تلقائي (يتغيّر كل مرة)", "linear-gradient(90deg,#e8f5ef,#faf3e6,#eaf2fb,#f3effa)", "#334155"));
  SHARE_PALS.forEach(p => wrap.querySelector(p.dark ? '[data-k="dark"]' : '[data-k="light"]').appendChild(mk(p.id, p.n, `linear-gradient(135deg,${p.a},${p.b})`, p.dark ? "#fff" : p.t)));
  wrap.querySelector(".sp-go").onclick = () => {
    if (!canvas) return;
    if (sel === "auto") { try { localStorage.setItem("sharePal", String((+localStorage.getItem("sharePal") || 0) + 1)); } catch (e) {} }
    canvas.toBlob(blob => {
      if (!blob) return;
      const file = new File([blob], "quran-app.png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: o.head || "", text: "📲 " + appShareLink() }).catch(() => {});
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = "quran-app.png";
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 3000);
        showToast("تم حفظ الصورة");
      }
    }, "image/png");
  };
  // 💾 حفظ الصورة في الجهاز مباشرة (بدون إرسالها لأحد)
  wrap.querySelector(".sp-save").onclick = () => {
    if (!canvas) return;
    canvas.toBlob(blob => {
      if (!blob) return;
      const d = new Date(), z = n => String(n).padStart(2, "0");
      const name = "quran-sunnah-" + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + "-" + z(d.getHours()) + z(d.getMinutes()) + z(d.getSeconds()) + ".png";
      const file = new File([blob], name, { type: "image/png" });
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      // آيفون لا يسمح للمواقع بالحفظ في «الصور» مباشرة: نفتح قائمة النظام وفيها «حفظ الصورة»
      if (isIOS && navigator.canShare && navigator.canShare({ files: [file] })) {
        showToast(tr("اختر «حفظ الصورة» لتُحفظ في الصور"));
        navigator.share({ files: [file] }).catch(() => {});
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      showToast(tr("تم حفظ الصورة في الجهاز (مجلد التنزيلات، وتظهر في الاستوديو)"));
    }, "image/png");
  };
  openSheet("مشاركة صورة", wrap);
  await draw();
}

/* رمز QR ثابت لرابط التطبيق (https://quran-sunnah.github.io/) — مولَّد مسبقًا، كل سطر بالست عشري */
const SHARE_QR = ["1fc54e7f","10598b41","1744225d","174d965d","175b925d","104f7e41","1fd5557f","000a2900","15411b12","17a8b0c9","13f275b7","011adae2","00656b4b","1b3f6dc9","0954808b","0f862e2a","18ff19eb","0605b94d","177a7d73","0893d94a","16fe7ff0","001f6317","1fcf8b5b","10461919","175a39f2","17448314","175086b9","104e5f02","1fdf7bdb"];
async function renderShareCanvas(o){
  if (o.kind === "asma") o = { ...o, head: "أسماء الله الحسنى" };
  if (!o.kind) o = { ...o, kind: /دعاء|أدعية|أذكار/.test(o.head || "") ? "dua" : "hadith" };
  const text = String(o.text || "").replace(/\s+/g, " ").trim();
  if (!text) return;
  const fam = o.quran ? "'Amiri Quran', 'IBM Plex Arabic'" : "'Salawat', 'IBM Plex Arabic'";
  try { await Promise.all([document.fonts.load("40px 'Salawat'", "\uFDFA"), document.fonts.load("500 40px 'IBM Plex Arabic'"), document.fonts.load("700 40px 'IBM Plex Arabic'"), (o.quran || o.ev) ? document.fonts.load("44px 'Amiri Quran'") : 0]); } catch (e) {}
  const W = 1080, pad = 70, inner = W - pad * 2, tp = 60;
  // المقاس: تلقائي (مربع على الأقل ويطول مع النص)، مربع ثابت، أو طولي للحالات (ستوري)
  const size = o.size || "auto";
  const topA = size === "story" ? 330 : 190, footA = size === "story" ? 300 : 170;
  const fixedH = size === "square" ? 1080 : size === "story" ? 1920 : 0;
  const baseFs = text.length > 700 ? 32 : text.length > 350 ? 36 : text.length > 140 ? 42 : text.length > 60 ? 48 : text.length > 30 ? 56 : 64;   // الأذكار القصيرة بخط أكبر
  const wantFs = Math.round(baseFs * (o.fsScale || 1));
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  ctx.direction = "rtl";
  ctx.font = "600 28px 'IBM Plex Arabic'";
  const srcTxt = o.source ? toArabicDigits(o.source) : "";
  const srcLines = srcTxt ? wrapText(ctx, srcTxt, inner - tp * 2) : [];
  // نص إضافي (الورود والشاهد من القرآن لأسماء الله الحسنى)
  const exFs = 34, exLh = 66;
  let exOcc = [], exEv = [];
  if (o.occ) { ctx.font = "600 30px 'IBM Plex Arabic'"; exOcc = wrapText(ctx, o.occ, inner - tp * 2); }
  if (o.ev && o.ev.length) { ctx.font = `400 ${exFs}px 'Amiri Quran', 'IBM Plex Arabic'`; o.ev.forEach(l => exEv.push(...wrapText(ctx, l, inner - tp * 2))); }
  const exBlock = (exOcc.length ? 30 + exOcc.length * 46 : 0) + (exEv.length ? 30 + exEv.length * exLh : 0);
  const lead = o.kind === "asma" ? 150 : 0;   // اسم الله بخط كبير داخل البطاقة
  // فضل الذكر (اختياري في بطاقة السبحة): عنوان صغير، ثم نص الفضل، ثم مصدره
  const fadl = o.fadl && o.fadl[0] ? o.fadl : null;
  const layout = f => {
    ctx.font = `500 ${f}px ${fam}`;
    const ls = wrapText(ctx, text, inner - tp * 2), l2 = Math.round(f * (o.quran ? 2.1 : 1.85));
    const sb = srcLines.length ? Math.round(f * 0.8) + 10 + 50 + (srcLines.length - 1) * 44 + 14 : 0;
    let fd = null, fb = 0;
    if (fadl) {
      const ff = Math.max(24, Math.round(f * 0.56)), fl = Math.round(ff * 1.95);
      ctx.font = `500 ${ff}px 'IBM Plex Arabic'`;
      const fls = wrapText(ctx, fadl[0], inner - tp * 2 - 20);
      ctx.font = "600 24px 'IBM Plex Arabic'";
      const fsl = fadl[1] ? toArabicDigits(fadl[1]).split("\n").flatMap(l => wrapText(ctx, l, inner - tp * 2)) : [];
      fd = { ff, fl, lines: fls, src: fsl };
      fb = 46 + 46 + 18 + ff + (fls.length - 1) * fl + (fsl.length ? 26 + fsl.length * 38 : 0) + 8;
    }
    let en = null, eb = 0;
    if (o.en) {
      const ef = Math.max(24, Math.min(34, Math.round(f * 0.62))), el = Math.round(ef * 1.5);
      ctx.font = `400 ${ef}px 'IBM Plex Arabic', Arial, sans-serif`;
      const els = wrapText(ctx, String(o.en).replace(/\s+/g, " ").trim(), inner - tp * 2);
      en = { ef, el, lines: els };
      eb = Math.round(f * 0.5) + 34 + (o.enFull ? 40 : 0) + ef + (els.length - 1) * el + (o.enSrc ? 44 : 0) + 10;
    }
    return { fs: f, lh: l2, lines: ls, srcBlock: sb, fd, en, cardH: tp + lead + f + (ls.length - 1) * l2 + Math.round(f * 0.45) + exBlock + eb + sb + fb + tp };
  };
  let L = layout(wantFs);
  if (fixedH) {   // تصغير الخط تلقائيًا حتى يتسع النص في المقاس الثابت
    const room = fixedH - topA - footA;
    while (L.cardH > room && L.fs > 22) L = layout(L.fs - 2);
  }
  const { fs, lh, lines, srcBlock, cardH, fd, en } = L;
  c._shrunk = fs < wantFs;
  const H = fixedH ? Math.max(fixedH, topA + cardH + footA) : Math.max(1080, topA + cardH + footA);
  c.width = W; c.height = H;
  const ctx2 = c.getContext("2d"); ctx2.direction = "rtl";
  // الخلفية: ألوان هادئة متجددة مع كل مشاركة
  const pal = o.pal || SHARE_PALS[0];
  const g = ctx2.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, pal.a); g.addColorStop(1, pal.b);
  ctx2.fillStyle = g; ctx2.fillRect(0, 0, W, H);
  const rg = ctx2.createRadialGradient(W / 2, H * 0.35, 40, W / 2, H * 0.35, W * 0.9);
  rg.addColorStop(0, "rgba(255,255,255,.10)"); rg.addColorStop(1, "rgba(255,255,255,0)");
  ctx2.fillStyle = rg; ctx2.fillRect(0, 0, W, H);
  // زخرفة هندسية خفيفة
  ctx2.strokeStyle = pal.p || "rgba(255,255,255,.05)"; ctx2.lineWidth = 1.5;
  for (let y = 0; y < H + 90; y += 90) for (let x = (y / 90 % 2) * 45; x < W + 90; x += 90) { drawStar8(ctx2, x, y, 24); ctx2.stroke(); }
  // البطاقة في منتصف المساحة بين العنوان والتذييل
  const cy = topA + Math.round((H - topA - footA - cardH) / 2);
  // العنوان
  ctx2.textAlign = "center"; ctx2.fillStyle = pal.t;
  ctx2.font = "700 46px 'IBM Plex Arabic'";
  ctx2.fillText(o.head || "", W / 2, cy - 60);
  roundRect(ctx2, pad, cy, inner, cardH, 36);
  ctx2.save(); ctx2.shadowColor = pal.dark ? "rgba(0,0,0,.25)" : "rgba(60,50,30,.14)"; ctx2.shadowBlur = 40; ctx2.shadowOffsetY = 10;
  ctx2.fillStyle = "#fffdf7"; ctx2.fill(); ctx2.restore();
  ctx2.strokeStyle = "#d4a017"; ctx2.lineWidth = 3; roundRect(ctx2, pad + 12, cy + 12, inner - 24, cardH - 24, 28); ctx2.stroke();
  // النص القصير (حتى ٤ أسطر) في الوسط، والطويل لليمين ليسهل قراءته
  let leadY = cy + tp;
  if (o.kind === "asma") {          // اسم الله بخط كبير داخل البطاقة
    ctx2.textAlign = "center"; ctx2.fillStyle = "#0f766e";
    ctx2.font = "700 76px 'IBM Plex Arabic'";
    ctx2.fillText(o.name || "", W / 2, leadY + 72);
    ctx2.fillStyle = "rgba(212,160,23,.7)"; ctx2.fillRect(W / 2 - 90, leadY + 112, 180, 3);
  }
  const centered = o.kind === "dua" ? lines.length <= 6 : o.kind === "asma" ? false : lines.length <= 4;
  ctx2.textAlign = centered ? "center" : "right"; ctx2.fillStyle = "#0f172a";
  ctx2.font = `500 ${fs}px ${fam}`;
  const tx = centered ? W / 2 : W - pad - tp;
  let y = cy + tp + lead + fs;
  const maxW = inner - tp * 2;
  lines.forEach((l, k) => {
    const last = k === lines.length - 1;
    if (!centered && !last) justifyLine(ctx2, l, tx, y, maxW);   // ضبط من الجانبين للنص الطويل، عدا السطر الأخير
    else ctx2.fillText(l, tx, y);
    if (!last) y += lh;
  });
  if (exOcc.length) {
    y += 30; ctx2.textAlign = "center"; ctx2.fillStyle = "#0f766e"; ctx2.font = "600 30px 'IBM Plex Arabic'";
    exOcc.forEach(l => { y += 46; ctx2.fillText(l, W / 2, y); });
  }
  if (exEv.length) {
    y += 30; ctx2.textAlign = "center"; ctx2.fillStyle = "#3b2f17"; ctx2.font = `400 ${exFs}px 'Amiri Quran', 'IBM Plex Arabic'`;
    exEv.forEach(l => { y += exLh; ctx2.fillText(l, W / 2, y); });
  }
  if (en) {   // الترجمة الإنجليزية تحت النص العربي (الواجهة الإنجليزية)
    y += Math.round(fs * 0.5) + 34;
    ctx2.fillStyle = "rgba(212,160,23,.35)"; ctx2.fillRect(pad + tp, y - 26, inner - tp * 2, 2);
    ctx2.save(); ctx2.direction = "ltr";
    const enCentered = en.lines.length <= 3;
    ctx2.textAlign = enCentered ? "center" : "left";
    const ex = enCentered ? W / 2 : pad + tp;
    if (o.enFull) { y += 30; ctx2.font = "700 22px 'IBM Plex Arabic', Arial, sans-serif"; ctx2.fillStyle = "#92400e"; ctx2.fillText(typeof o.enFull === "string" ? o.enFull : "Translation of the full hadith", ex, y); y += 10; }
    y += en.ef; ctx2.font = `400 ${en.ef}px 'IBM Plex Arabic', Arial, sans-serif`; ctx2.fillStyle = "#1f2937";
    en.lines.forEach((l, k) => { ctx2.fillText(l, ex, y); if (k < en.lines.length - 1) y += en.el; });
    if (o.enSrc) { y += 40; ctx2.font = "500 21px 'IBM Plex Arabic', Arial, sans-serif"; ctx2.fillStyle = "#64748b"; ctx2.fillText(o.enSrc, ex, y); }
    ctx2.restore();
    y += 10;
  }
  if (srcLines.length){
    const divY = y + Math.round(fs * 0.8) + 10;
    ctx2.fillStyle = "rgba(212,160,23,.7)"; ctx2.fillRect(W / 2 - 60, divY, 120, 3);
    ctx2.font = "600 28px 'IBM Plex Arabic'"; ctx2.fillStyle = "#0f766e"; ctx2.textAlign = "center";
    let sy = divY + 50;
    srcLines.forEach(l => { ctx2.fillText(l, W / 2, sy); sy += 44; });
    y = sy - 44 + 14;
  }
  if (fd) {
    // فاصل رقيق بعرض البطاقة، ثم شارة «فضله»
    let fy = y + 46;
    ctx2.fillStyle = "rgba(212,160,23,.28)"; ctx2.fillRect(pad + tp, fy, inner - tp * 2, 2);
    fy += 46;
    ctx2.font = "700 24px 'IBM Plex Arabic'"; ctx2.textAlign = "center";
    const lw = ctx2.measureText("فضله").width + 44;
    roundRect(ctx2, W / 2 - lw / 2, fy - 30, lw, 42, 21); ctx2.fillStyle = "rgba(15,118,110,.09)"; ctx2.fill();
    ctx2.fillStyle = "#0f766e"; ctx2.fillText("فضله", W / 2, fy);
    fy += 18 + fd.ff;
    ctx2.font = `500 ${fd.ff}px 'IBM Plex Arabic'`; ctx2.fillStyle = "#3b2f17";
    fd.lines.forEach((l, k) => { ctx2.fillText(l, W / 2, fy); if (k < fd.lines.length - 1) fy += fd.fl; });
    if (fd.src.length) {
      fy += 26;
      ctx2.font = "600 24px 'IBM Plex Arabic'"; ctx2.fillStyle = "#0f766e";
      fd.src.forEach(l => { fy += 38; ctx2.fillText(l, W / 2, fy); });
    }
  }
  // التذييل: رمز QR صغير يفتح الموقع مباشرة، وبجانبه الاسم والرابط مكتوبًا (لمن يشاهد الصورة على جواله نفسه)
  {
    const q = 3, qn = SHARE_QR.length, quiet = 8, box = qn * q + quiet * 2;   // ٣ نقاط لكل مربع: أصغر حجم يبقى مقروءًا بعد ضغط الواتساب
    const nameTxt = "القرآن الكريم والسنة النبوية", linkTxt = "quran-sunnah.github.io";
    const fName = "500 19px 'IBM Plex Arabic'", fLink = "500 19px 'IBM Plex Arabic', Roboto, 'Segoe UI', Arial, sans-serif";
    ctx2.font = fName; const nameW = ctx2.measureText(nameTxt).width;
    ctx2.font = fLink; const linkW = ctx2.measureText(linkTxt).width;
    const tw = Math.max(nameW, linkW), gap = 14, gw = box + gap + tw;
    const cyF = H - footA / 2 + (size === "story" ? -40 : 0);
    const gx = (W - gw) / 2, qx = Math.round(gx), qy = Math.round(cyF - box / 2);
    roundRect(ctx2, qx, qy, box, box, 8); ctx2.fillStyle = "#fff"; ctx2.fill();
    ctx2.fillStyle = "#0b3b36";
    SHARE_QR.forEach((h, r) => { const bits = parseInt(h, 16).toString(2).padStart(qn, "0").slice(-qn);
      for (let k = 0; k < qn; k++) if (bits[k] === "1") { const x0 = Math.round(qx + quiet + k * q), y0 = Math.round(qy + quiet + r * q); ctx2.fillRect(x0, y0, Math.round(qx + quiet + (k + 1) * q) - x0, Math.round(qy + quiet + (r + 1) * q) - y0); } });
    const tcx = gx + box + gap + tw / 2;   // السطران في وسط مساحتهما بجانب الرمز
    ctx2.save(); ctx2.globalAlpha = 0.62;   // لون أخف لا يزاحم النص الأصلي
    ctx2.fillStyle = pal.f || "rgba(255,255,255,.9)"; ctx2.textAlign = "center";
    ctx2.direction = "rtl"; ctx2.font = fName; ctx2.fillText(nameTxt, tcx, cyF - 5);
    ctx2.direction = "ltr"; ctx2.font = fLink; ctx2.fillText(linkTxt, tcx, cyF + 21);
    ctx2.restore(); ctx2.direction = "rtl";
  }
  return c;
}

/* =========================================================
   📗 أدوات الحفظ في المصحف: الجديد / آخر ما حفظت / القديم، استمع، تسجيل، حفظت
   ========================================================= */
const hzTool = { seg: "new", phase: "idle", mr: null, stream: null, chunks: [], t0: 0, timer: null, url: "", audio: null, hidOwn: false };
const HZ_SEGS = [["new", "الحفظ الجديد", "New"], ["rec", "آخر ما حفظت", "Recent"], ["far", "المحفوظ القديم", "Older"]];
function hzListenOpt(kind){
  let o = null; try { o = JSON.parse(localStorage.getItem("hzListenOpt") || "null"); } catch (e) {}
  o = o && typeof o === "object" ? o : {};
  const k = o[kind] || {};
  return { w: +k.w || (kind === "new" ? 3 : 1), e: +k.e || 1 };
}
function hzListenSave(kind, w, e){
  let o = {}; try { o = JSON.parse(localStorage.getItem("hzListenOpt") || "{}") || {}; } catch (x) {}
  o[kind] = { w, e }; try { localStorage.setItem("hzListenOpt", JSON.stringify(o)); } catch (x) {}
}
function hzOpenListen(){
  const kind = hzTool.seg, o = hzListenOpt(kind);
  const opts = (vals, cur) => vals.map(v => `<option value="${v}" ${v === cur ? "selected" : ""}>${numL(v)}</option>`).join("");
  openSheet("🎧 " + tr("الاستماع"), `
    <div class="rp-grid hz-setup">
      <label>${tr("تكرار الورد")} <select id="hzLw">${opts([1, 2, 3, 5, 7, 10, 20], o.w)}</select></label>
      <label>${tr("تكرار كل آية")} <select id="hzLe">${opts([1, 2, 3, 5, 10], o.e)}</select></label>
    </div>
    <p class="tf-range">${tr("يتوقف بعد آخر آية في المقطع. ولآية واحدة أو نطاق تختاره: اضغط على الآية.")}</p>
    <div class="sheet-actions"><button class="primary" onclick="hzListenGo()">▶ ${tr("ابدأ")}</button></div>`);
}
function hzListenGo(){
  const w = +document.getElementById("hzLw").value || 1, e = +document.getElementById("hzLe").value || 1;
  hzListenSave(hzTool.seg, w, e); closeSheet();
  hifzListen(hzTool.seg, { w, e });
}
function hzSegs(){
  const h = getHifz(); if (!h) return [];
  const seq = hifzSeq(h);
  return HZ_SEGS.filter(([k]) => k === "new" ? !!hifzNew(h, seq) : k === "rec" ? !!hifzRecent(h) : !!hifzFar(h, seq));
}
function hzSegPages(kind){
  const h = getHifz(); if (!h) return [];
  const seq = hifzSeq(h);
  const r = kind === "new" ? hifzNew(h, seq) : kind === "rec" ? hifzRecent(h) : hifzFar(h, seq);
  if (!r) return [];
  const sq = r.seq || seq;
  const out = []; for (let k = r[0]; k < r[1]; k++) { const pg = hifzPageOf(sq, k); if (pg && out.indexOf(pg) < 0) out.push(pg); }
  return out;
}
function hzSetSeg(k){
  if (hzTool.phase === "rec") return;
  hzTool.seg = k; hzToolReset();
  const pages = hzSegPages(k);
  if (pages.length && pages.indexOf(mushafPage) < 0) showMushafPage(pages[0]); else updateTadBar(mushafPage);
}
function hzToolRender(bar, info, p){
  const EN = currentLang() === "en";
  bar.classList.add("two", "hz-tools"); bar.classList.remove("after");
  const segs = hzSegs();
  if (!segs.some(([k]) => k === hzTool.seg)) hzTool.seg = "new";
  const h = getHifz(), seq = h ? hifzSeq(h) : [];
  const r = hzTool.seg === "new" ? hifzNew(h, seq) : hzTool.seg === "rec" ? hifzRecent(h) : hifzFar(h, seq);
  const pages = hzSegPages(hzTool.seg), inSeg = pages.indexOf(p) >= 0;
  if (hzTool.seg === "new" && inSeg) { try { if (h && !(h.resume && h.resume.pos === h.pos && h.resume.page === p)) { h.resume = { pos: h.pos, page: p }; saveHifz(h); } } catch (e) {} }
  let label;
  if (hzTool.phase === "rec") label = "🔴 " + tr("جارٍ التسجيل") + ' <span class="hb-time"></span> · ' + tr("اقرأ من حفظك");
  else if (hzTool.phase === "review") label = tr("استمع لتسجيلك وقارنه بالمكتوب");
  else if (!inSeg) label = info.today && hzTool.seg === "new" ? tr("أتممت ورد اليوم ✅") : tr("خارج المقطع") + " · " + escHtml(tadWhereShort(pages));
  else label = (info.today && hzTool.seg === "new" ? tr("ورد الغد") : tr(HZ_SEGS.find(x => x[0] === hzTool.seg)[1])) + ": " + escHtml(r ? hifzRangeLabel(r.seq || seq, r[0], r[1]) : "");
  let btns;
  if (hzTool.phase === "rec") btns = `<button type="button" class="primary" onclick="hzRecStop()">⏹ ${tr("إيقاف")}</button><button type="button" onclick="hzRecCancel()">${tr("إلغاء")}</button>`;
  else if (hzTool.phase === "review") btns = `<button type="button" class="hb-play" onclick="hzRecPlay()">${hzTool.audio && !hzTool.audio.paused ? "⏸ " + tr("إيقاف مؤقت") : "▶ " + tr("تسجيلي")}</button>`
    + (hzTool.seg === "new" ? `<button type="button" class="primary" onclick="hzMastered()">✅ ${tr("أتقنته")}</button><button type="button" onclick="hzAgain()">🔁 ${tr("أعيده غدًا")}</button>`
      : `<button type="button" class="primary" onclick="hzToolReset(true)">✓ ${tr("إنهاء")}</button>`);
  else btns = `<button type="button" onclick="hzOpenListen()">🎧 ${tr("استمع")}</button><button type="button" onclick="hzRecStart()">🎙 ${tr("تسجيل")}</button>`
    + (hzTool.seg === "new" ? `<button type="button" class="primary" onclick="hifzDoneFromReader()">✅ ${info.today ? tr("حفظت ورد الغد") : tr("حفظت")}</button>` : "");
  const segHtml = segs.length > 1 ? `<div class="hb-seg" role="tablist">${segs.map(([k, ar, en]) => `<button type="button" role="tab" aria-selected="${k === hzTool.seg}" class="${k === hzTool.seg ? "on" : ""}" ${hzTool.phase === "rec" ? "disabled" : ""} onclick="hzSetSeg('${k}')">${EN ? en : ar}</button>`).join("")}</div>` : "";
  bar.innerHTML = segHtml + `<span class="tb-l">${label}</span><div class="tb-btns">${btns}</div>`;
  hzRecTick();
}
function hzToolReset(rerender){
  if (hzTool.audio) { try { hzTool.audio.pause(); } catch (e) {} hzTool.audio = null; }
  if (hzTool.url) { try { URL.revokeObjectURL(hzTool.url); } catch (e) {} hzTool.url = ""; }
  if (hzTool.phase === "rec") hzRecCancel(true);
  hzTool.phase = "idle";
  if (hzTool.hidOwn) { hzTool.hidOwn = false; try { toggleHifz(false); } catch (e) {} }
  if (rerender) try { updateTadBar(mushafPage); } catch (e) {}
}
function hzToolLeave(){ if (hzTool.phase !== "idle" || hzTool.url) hzToolReset(); }
function hzHide(on){
  // «تسجيل»: يُخفى النص كله وتبقى أرقام الآيات (المصحف المكتوب)، والضغط على كلمة يُظهرها
  if (mushafMode() !== "text") { if (on) showToast(tr("إخفاء النص متاح في المصحف المكتوب")); return; }
  hifz.on = on;
  const box = document.getElementById("mrTxt");
  box?.classList.toggle("hifz", on);
  box?.querySelectorAll(".w.shown").forEach(w => w.classList.remove("shown"));
  document.getElementById("mushafReader")?.classList.toggle("hifz-on", on);
  document.getElementById("mrHifzBtn")?.classList.toggle("on", on);
  document.getElementById("hifzBar")?.remove();
  hzTool.hidOwn = on;
}
async function hzRecStart(){
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") { showToast(tr("التسجيل غير مدعوم في هذا المتصفح.")); return; }
  if (recite.active) stopRecite();
  const pages = hzSegPages(hzTool.seg);
  if (pages.length && pages.indexOf(mushafPage) < 0) showMushafPage(pages[0]);
  try { hzTool.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { showToast(tr("لم يُسمح باستخدام الميكروفون. اسمح به من إعدادات المتصفح ثم أعد المحاولة.")); return; }
  let mr; try { mr = new MediaRecorder(hzTool.stream); } catch (e) { hzTool.stream.getTracks().forEach(t => t.stop()); showToast(tr("التسجيل غير مدعوم في هذا المتصفح.")); return; }
  hzTool.mr = mr; hzTool.chunks = []; hzTool.page = mushafPage;
  mr.ondataavailable = e => { if (e.data && e.data.size) hzTool.chunks.push(e.data); };
  mr.onstop = async () => {
    clearInterval(hzTool.timer);
    try { hzTool.stream.getTracks().forEach(t => t.stop()); } catch (e) {}
    if (hzTool.cancel) { hzTool.cancel = false; return; }
    const blob = new Blob(hzTool.chunks, { type: mr.mimeType || "audio/webm" });
    hzHide(false);
    document.querySelectorAll("#mrTxt .w.shown").forEach(w => w.classList.remove("shown"));
    if (blob.size < 500) { hzTool.phase = "idle"; updateTadBar(mushafPage); return; }
    // يبقى التسجيل على الجهاز فقط، ويظهر في «تسجيلاتي» لصفحة البداية
    try { await recSave(hzTool.page, blob, hzTool.t0); } catch (e) {}
    hzTool.url = URL.createObjectURL(blob);
    hzTool.phase = "review";
    if (hzTool.seg === "new" || hzTool.seg === "rec" || hzTool.seg === "far") { const pages = hzSegPages(hzTool.seg); if (pages.length && pages.indexOf(mushafPage) < 0) showMushafPage(pages[0]); }
    updateTadBar(mushafPage);
    hzRecPlay();
  };
  hzTool.cancel = false;
  mr.start(); hzTool.t0 = Date.now(); hzTool.phase = "rec";
  hzHide(true);
  hzTool.timer = setInterval(hzRecTick, 500);
  updateTadBar(mushafPage);
}
function hzRecTick(){
  const el = document.querySelector("#tadBar .hb-time"); if (!el || hzTool.phase !== "rec") return;
  const sec = Math.floor((Date.now() - hzTool.t0) / 1000);
  el.textContent = "\u2066" + numL(Math.floor(sec / 60)) + ":" + (currentLang() === "en" ? String(sec % 60).padStart(2, "0") : toArabicDigits(String(sec % 60).padStart(2, "0"))) + "\u2069";
}
function hzRecStop(){ if (hzTool.mr && hzTool.mr.state === "recording") hzTool.mr.stop(); }
function hzRecCancel(silent){
  if (hzTool.mr && hzTool.mr.state === "recording") { hzTool.cancel = true; hzTool.mr.stop(); }
  hzHide(false); hzTool.phase = "idle";
  if (!silent) updateTadBar(mushafPage);
}
function hzRecPlay(){
  if (!hzTool.url) return;
  if (!hzTool.audio) { hzTool.audio = new Audio(hzTool.url); hzTool.audio.onended = hzTool.audio.onpause = hzTool.audio.onplay = () => { const b = document.querySelector("#tadBar .hb-play"); if (b) b.textContent = hzTool.audio && !hzTool.audio.paused ? "⏸ " + tr("إيقاف مؤقت") : "▶ " + tr("تسجيلي"); }; }
  if (hzTool.audio.paused) { if (hzTool.audio.ended) hzTool.audio.currentTime = 0; hzTool.audio.play().catch(() => {}); } else hzTool.audio.pause();
}
function hzMastered(){ hzToolReset(); hifzDoneFromReader(); }
function hzAgain(){
  hzToolReset();
  const h = getHifz(); if (h) { planLog(h, todayKey(), "rlog"); saveHifz(h); }
  updateTadBar(mushafPage);
  showToast(tr("🔁 يبقى المقطع للمراجعة، يسّر الله لك"));
}

/* 📝 ملاحظات الحفظ: خاصة بالحفظ ومنفصلة عن دفتر التدبّر */
function hifzNotes(){ return lsJSON("hifzNotes", {}, isObj); }
function hifzNoteGet(s, a){ const n = hifzNotes()[s + ":" + a]; return n && n.t ? n : null; }
function hifzNoteSet(s, a, t){
  const all = hifzNotes(), k = s + ":" + a;
  if (String(t || "").trim()) all[k] = { t: String(t), d: todayKey() }; else delete all[k];
  try { localStorage.setItem("hifzNotes", JSON.stringify(all)); } catch (e) {}
  try { hifzNoteMarks(); updateHifzNoteCount(); } catch (e) {}
}
function hifzNoteMarks(){
  const box = document.getElementById("mrTxt"); if (!box) return;
  box.querySelectorAll(".w.m.hn").forEach(w => w.classList.remove("hn"));
  if (mushafCtx !== "hifz") return;
  const all = hifzNotes();
  Object.keys(all).forEach(k => { const [s, a] = k.split(":"); box.querySelectorAll(`.ay[data-s="${s}"][data-a="${a}"] .w.m`).forEach(w => w.classList.add("hn")); });
}
function openHifzNote(s, a){
  ayahSel.menu = false;
  const n = hifzNoteGet(s, a);
  openSheet("📝 " + tr("ملاحظة حفظ") + " · " + tr("سورة") + " " + quranSurahs[s - 1].n + " · " + numL(a), `
    <p class="tf-range">${tr("مثل: متشابهة مع آية أخرى، أو كلمة أخطئ فيها. تُحفظ تلقائيًا، وهي خاصة بالحفظ.")}</p>
    <textarea id="hzNoteTa" class="td-note" rows="4" dir="auto" oninput="tdGrow(this);hifzNoteSet(${s},${a},this.value)">${escHtml(n ? n.t : "")}</textarea>
    <div class="sheet-actions"><button class="primary" onclick="closeSheet()">${tr("تم")}</button>${n ? `<button onclick="hifzNoteSet(${s},${a},'');closeSheet()">🗑️ ${tr("حذف")}</button>` : ""}</div>`);
  setTimeout(() => { const t = document.getElementById("hzNoteTa"); if (t) { tdGrow(t); t.focus(); } }, 50);
}
function updateHifzNoteCount(){ const el = document.getElementById("hzNoteCount"); if (el) { const n = Object.keys(hifzNotes()).length; el.textContent = n ? "(" + numL(n) + ")" : ""; } }
function openHifzNotes(){
  const all = hifzNotes();
  const items = Object.entries(all).map(([k, v]) => { const [s, a] = k.split(":").map(Number); return { s, a, v }; })
    .sort((x, y) => x.s - y.s || x.a - y.a);
  openSheet("📝 " + tr("ملاحظات الحفظ"), items.length ? `<div class="tad-book">${items.map(x => `
    <div class="tb-item"><div class="tb-h"><b>${tr("سورة")} ${quranSurahs[x.s - 1].n} · ${tr("الآية")} ${numL(x.a)}</b></div>
      <div class="tb-note" dir="auto">${escHtml(x.v.t).replace(/\n/g, "<br>")}</div>
      <div class="tb-act"><button onclick="closeSheet();pendingCtx='hifz';openMushafAtAyah(${x.s},${x.a})">📖 ${tr("المصحف")}</button><button onclick="openHifzNote(${x.s},${x.a})">✏️ ${tr("تعديل")}</button></div></div>`).join("")}</div>`
    : `<p class="tb-empty">${tr("لا توجد ملاحظات بعد. في مصحف الحفظ اضغط على الآية ثم «ملاحظة حفظ».")}</p>`);
}

/* قائمة الآية: استماع آية واحدة، ومشاركة نص أو صورة (النص من مصحف التطبيق دون تعديل) */
async function ayahMenuPlayOne(s, a){
  unlockReciteAudio();
  ayahSel.menu = false; closeSheet();
  if (!recite.active) { try { await loadAyatData(); } catch (e) { return; } buildAyatIndex(); recite.active = true; }
  reciteRange.on = false;
  reciteTimer.mode = "upto"; reciteTimer.stopKey = s * 1000 + a; reciteTimer.msg = ""; reciteTimer.list = null;
  playAyah(s, a, false);
}
async function ayahText(s, a){
  try { if (!self.QURAN_TEXT) await loadScriptOnce("js/quran-text.js"); } catch (e) {}
  return quranAyahText(s, a);
}
async function ayahMenuShare(s, a){
  const t = await ayahText(s, a); if (!t) { showToast(tr("تعذّر نسخ الآية")); return; }
  closeSheet();
  handleDuaCopy("﴿" + t + "﴾ [" + quranSurahs[s - 1].n + ": " + a + "]", "القرآن الكريم");
}
async function ayahMenuImage(s, a){
  const t = await ayahText(s, a); if (!t) { showToast(tr("تعذّر نسخ الآية")); return; }
  closeSheet();
  shareCardImage({ kind: "dua", head: "القرآن الكريم", text: "﴿" + t + "﴾", source: "سورة " + quranSurahs[s - 1].n + "، الآية " + toArabicDigits(a), quran: true });
}

/* =========================================================
   🙈 اختبار الحفظ: تغطية الآيات ثم كشفها بلمسة
   ========================================================= */
/* اختبار الحفظ قبل التسجيل: تُغطّى آيات الحفظ الجديد، يقرأ من حفظه، ثم يُظهرها ويقيّم نفسه */
function hifzTestStart(){
  const box = document.querySelector("#sheetBody .hz-new"), flow = document.getElementById("hzFlow");
  if (!box || !flow) return;
  box.classList.add("hz-test");
  box.querySelectorAll(".mcrop, .tcrop").forEach(m => m.classList.remove("revealed"));
  flow.innerHTML = `<p class="hz-q">غطّينا الآيات. اقرأها من حفظك، ثم اضغط «أظهر الآيات» وقارن.</p>
    <button class="primary" onclick="hifzTestReveal()">👁️ أظهر الآيات</button>`;
  box.scrollIntoView({ behavior: "smooth", block: "start" });
}
function hifzTestReveal(){
  const box = document.querySelector("#sheetBody .hz-new"), flow = document.getElementById("hzFlow");
  if (box) box.querySelectorAll(".mcrop, .tcrop").forEach(m => m.classList.add("revealed"));
  if (!flow) return;
  flow.innerHTML = `<p class="hz-q">كيف كان حفظك؟</p>
    <button class="primary" onclick="hifzDone()">✅ أتقنته، سجّل ورد اليوم</button>
    <button onclick="hifzNeedReview()">🔁 أعيده غدًا</button>`;
}
function hifzNeedReview(){
  const h = getHifz(); if (!h) return;
  planLog(h, todayKey(), "rlog");
  saveHifz(h);
  const box = document.querySelector("#sheetBody .hz-new");
  if (box) box.classList.remove("hz-test");
  const flow = document.getElementById("hzFlow");
  if (flow) flow.innerHTML = `<p class="hz-q">يبقى المقطع نفسه ورد الغد، فراجعه بتمهّل. بارك الله فيك.</p>
    <button class="primary" onclick="hifzTestStart()">🙈 اختبرني مرة أخرى</button>`;
  if (typeof showToast === "function") showToast("🔁 يبقى المقطع للمراجعة، يسّر الله لك");
}
/* تقويم الشهر لكل خطة: ✓ يوم أُنجز فيه الورد، ودائرة يوم مراجعة الحفظ. لا لون للأيام الفارغة */
var planCalState = { kind: "", y: 0, m: 0 };
function openPlanCal(kind, y, m){
  const now = new Date();
  if (y === undefined) { y = now.getFullYear(); m = now.getMonth(); }
  if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; }
  planCalState = { kind, y, m };
  const o = kind === "khatma" ? getKhatma() : kind === "tad" ? getTad() : getHifz();
  if (!o) return;
  const log = new Set(Array.isArray(o.log) ? o.log : (o.last ? [o.last] : []));
  const rlog = new Set(Array.isArray(o.rlog) ? o.rlog : []);
  const first = new Date(y, m, 1), nDays = new Date(y, m + 1, 0).getDate();
  const lead = (first.getDay() + 1) % 7;   // الأسبوع يبدأ بالسبت
  const today = todayKey();
  let cells = "";
  for (let i = 0; i < lead; i++) cells += `<span class="pc-d pc-empty"></span>`;
  let cnt = 0;
  for (let d = 1; d <= nDays; d++) {
    const key = todayKey(new Date(y, m, d));
    const done = log.has(key), rev = !done && rlog.has(key);
    if (done) cnt++;
    cells += `<span class="pc-d${done ? " pc-done" : ""}${rev ? " pc-rev" : ""}${key === today ? " pc-today" : ""}"><b>${toArabicDigits(d)}</b>${done ? "<i>✓</i>" : rev ? "<i>↻</i>" : ""}</span>`;
  }
  const months = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
  const title = kind === "khatma" ? "📆 سجل الختمة" : kind === "tad" ? "📆 سجل التدبّر" : "📆 سجل الحفظ";
  const isNow = y === now.getFullYear() && m === now.getMonth();
  openSheet(title, `<div class="plan-cal">
    <div class="pc-nav">
      <button aria-label="الشهر السابق" onclick="openPlanCal('${kind}', ${y}, ${m - 1})">›</button>
      <b>${months[m]} ${toArabicDigits(y)}</b>
      <button aria-label="الشهر التالي" ${isNow ? "disabled" : ""} onclick="openPlanCal('${kind}', ${y}, ${m + 1})">‹</button>
    </div>
    <div class="pc-grid">${(typeof currentLang === "function" && currentLang() === "en" ? ["Sa","Su","Mo","Tu","We","Th","Fr"] : ["س","ح","ن","ث","ر","خ","ج"]).map(w => `<span class="pc-w">${w}</span>`).join("")}${cells}</div>
    <p class="pc-sum">${cnt ? "أنجزت الورد في " + toArabicDigits(cnt) + (cnt === 1 ? " يوم" : cnt === 2 ? " يومين" : cnt <= 10 ? " أيام" : " يومًا") + " هذا الشهر" : "لا أيام مسجّلة في هذا الشهر بعد"}</p>
    <p class="pc-key"><span><i class="k-done">✓</i> أنجزت الورد</span>${kind === "hifz" ? `<span><i class="k-rev">↻</i> يوم مراجعة</span>` : ""}</p>
  </div>`);
}
function hifzTestToggle(btn){
  const box = btn.parentElement.querySelector(".hz-new");
  if (!box) return;
  const on = box.classList.toggle("hz-test");
  box.querySelectorAll(".mcrop").forEach(m => m.classList.remove("revealed"));
  btn.textContent = on ? "👁️ إظهار كل الآيات" : "🙈 اختبار الحفظ: أخفِ الآيات";
}
document.addEventListener("click", e => {
  const m = e.target.closest && e.target.closest(".hz-test .mcrop:not(.revealed), .hz-test .tcrop:not(.revealed)");
  if (!m) return;
  e.stopPropagation(); e.preventDefault();
  m.classList.add("revealed");
}, true);

try { renderOccasionBar(); } catch (e) {}


/* =========================================================
   📖 «أكمل القراءة» في الرئيسية
   ========================================================= */
function st_done(k){ try { return khatmaStatus(k).done; } catch (e) { return false; } }
function renderResumeCard(){
  // يظهر فقط عند وجود ختمة جارية أو علامة مضافة
  const c = document.getElementById("resumeCard");
  if (!c) return;
  const k = typeof getKhatma === "function" ? getKhatma() : null;
  const kOn = k && !st_done(k);
  const marks = typeof marksOf === "function" ? marksOf("read") : [];
  const kb = document.getElementById("resumeKhatma");
  if (!kOn && !marks.length) { c.classList.add("hidden"); syncSmartResume(); return; }
  let target;
  if (kOn) {
    target = khatmaResumePage(k);
    const st = khatmaStatus(k);
    const remain = Math.max(0, st.targetEnd - k.reached);
    document.getElementById("resumeInfo").textContent = "ورد الختمة: سورة " + surahOfPage(target).n + " · صفحة " + target;
    if (kb) {
      kb.querySelector("i").style.width = st.pct + "%";
      kb.querySelector("small").textContent = "الختمة " + st.pct + "٪ · " + juzOfPage(Math.max(1, k.reached)).n + (remain ? " · ورد اليوم " + remain + " صفحة" : " · أنهيت ورد اليوم");
      kb.classList.remove("hidden");
    }
  } else {
    const m = marks[0];
    target = m.p;
    document.getElementById("resumeInfo").textContent = "العلامة" + (m.name ? " «" + m.name + "»" : "") + ": سورة " + surahOfPage(target).n + " · صفحة " + target;
    if (kb) kb.classList.add("hidden");
  }
  c.onclick = () => openMushaf(target, "read");
  c.classList.remove("hidden");
  syncSmartResume();
}
/* «أكمل القراءة» داخل بطاقة «الآن» */
function syncSmartResume(){
  const sr = document.getElementById("smartResume");
  const c = document.getElementById("resumeCard");
  if (!sr || !c) return;
  if (c.classList.contains("hidden")) { sr.classList.add("hidden"); return; }
  const info = document.getElementById("resumeInfo")?.textContent || "";
  const kb = document.getElementById("resumeKhatma");
  const kOn = kb && !kb.classList.contains("hidden");
  const kTxt = kOn ? (kb.querySelector("small")?.textContent || "") : "";
  sr.querySelector("small").textContent = kOn && kTxt ? info + " · " + kTxt.split(" · ")[0] : info;
  const bar = sr.querySelector(".sr-kh");
  bar.classList.toggle("hidden", !kOn);
  if (kOn) bar.querySelector("i").style.width = (kb.querySelector("i")?.style.width || "0%");
  sr.onclick = c.onclick;
  sr.classList.remove("hidden");
}

/* =========================================================
   💡 إبقاء الشاشة مضاءة أثناء القراءة والأذكار
   ========================================================= */
let _wakeLock = null;
const AWAKE_ROUTES = ["morning", "evening", "prayer", "sleep", "tasbeeh"];
function wantAwake(){
  const h = String(location.hash || "").replace("#", "");
  return document.visibilityState === "visible" && (h.startsWith("mushaf-") || AWAKE_ROUTES.includes(h));
}
async function updateWakeLock(){
  if (!("wakeLock" in navigator)) return;
  try {
    if (wantAwake()) {
      if (!_wakeLock) {
        _wakeLock = await navigator.wakeLock.request("screen");
        _wakeLock.addEventListener("release", () => { _wakeLock = null; });
      }
    } else if (_wakeLock) {
      const w = _wakeLock; _wakeLock = null; await w.release();
    }
  } catch (e) { _wakeLock = null; }
}
window.addEventListener("hashchange", updateWakeLock);
document.addEventListener("visibilitychange", updateWakeLock);
setTimeout(updateWakeLock, 1500);

/* =========================================================
   📲 زر «ثبّت التطبيق»
   ========================================================= */
let _installEvt = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); _installEvt = e; renderInstallCard(); });
window.addEventListener("appinstalled", () => { _installEvt = null; try { localStorage.setItem("appInstalled", "1"); } catch (e) {} renderInstallCard(); });
function isStandalone(){
  return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
}
function isIOS(){
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function isAndroid(){ return /android/i.test(navigator.userAgent); }
/* المتصفح المصغّر داخل التطبيقات (واتساب، إنستقرام، سناب، تويتر…) لا يسمح بالتثبيت */
function inAppBrowser(){
  const ua = navigator.userAgent || "";
  return /FBAN|FBAV|FB_IAB|Instagram|Line\/|Twitter|Snapchat|TikTok|musical_ly|Bytedance|MicroMessenger|WhatsApp|Telegram|GSA\/|; wv\)/i.test(ua);
}
function installAvailable(){
  if (isStandalone()) return false;
  return !!_installEvt || isIOS() || isAndroid() || inAppBrowser();
}
/* البطاقة تظهر لكل من يفتح الرابط دون تثبيت، وتختفي بعد التثبيت؛ زر الإغلاق يخفيها لهذه الزيارة فقط */
function installCardDismissed(){
  try { return sessionStorage.getItem("installHide") === "1"; } catch (e) { return false; }
}
function renderInstallCard(){
  const c = document.getElementById("installCard");
  if (c) c.classList.toggle("hidden", installCardDismissed() || !installAvailable());
  const row = document.getElementById("installRowBtn"), done = document.getElementById("installRowDone");
  if (row && done) { const st = isStandalone(); row.hidden = st; done.hidden = !st; }
}
function dismissInstall(){
  try { sessionStorage.setItem("installHide", "1"); } catch (e) {}
  renderInstallCard();
}
function installSteps(){
  const url = location.origin + location.pathname;
  const wrap = document.createElement("div");
  wrap.className = "ios-steps";
  const en = currentLang() === "en", L = (a, e) => en ? e : a;
  if (inAppBrowser()) {
    wrap.innerHTML = '<p class="inapp-msg">' + L('فتحت الرابط من تطبيق آخر لا يسمح بالتثبيت. افتحه في ', 'You opened the link inside another app that does not allow installing. Open it in ')
      + (isIOS() ? '<b>Safari</b>' : '<b>Chrome</b>') + L(' ثم ثبّت التطبيق.', ', then install the app.') + '</p>'
      + (isIOS()
        ? L('<ol><li>اضغط <b>«…»</b> أو زر المشاركة.</li><li>اختر <b>«فتح في Safari»</b>.</li></ol>', '<ol><li>Tap <b>“…”</b> or the Share button.</li><li>Choose <b>“Open in Safari”</b>.</li></ol>')
        : L('<ol><li>اضغط الزر بالأسفل لفتحه في Chrome.</li><li>أو اضغط <b>⋮</b> ثم «فتح في المتصفح».</li></ol>', '<ol><li>Tap the button below to open it in Chrome.</li><li>Or tap <b>⋮</b>, then “Open in browser”.</li></ol>'))
      + '<div class="inapp-btns">'
      + (isAndroid() ? '<a class="inapp-go" href="intent://' + url.replace(/^https?:\/\//, "") + '#Intent;scheme=https;package=com.android.chrome;end">' + L('فتح في Chrome', 'Open in Chrome') + '</a>' : '')
      + '<button type="button" class="inapp-copy">' + L('نسخ الرابط', 'Copy link') + '</button></div>';
    wrap.querySelector(".inapp-copy").onclick = () => copyToClipboard(url);
  } else if (isIOS()) {
    wrap.innerHTML = L('<ol><li>افتح الرابط في <b>Safari</b>.</li><li>اضغط زر النقاط الثلاث <b>«⋯»</b> بجانب شريط العنوان، ثم اختر <b>«مشاركة»</b>.</li><li>اضغط <b>«المزيد»</b> (أيقونة الخطوط) في قائمة المشاركة، أو اسحب القائمة إلى الأعلى.</li><li>اختر <b>«إضافة إلى الشاشة الرئيسية»</b>.</li><li>أبقِ خيار <b>«فتح كتطبيق ويب»</b> مفعّلًا، ثم اضغط <b>«إضافة»</b>.</li></ol><p class="inapp-note">إن كان زر المشاركة ظاهرًا أسفل الشاشة مباشرةً (في الإصدارات الأقدم)، فاضغطه وابدأ من الخطوة ٣.</p>',
      '<ol><li>Open the link in <b>Safari</b>.</li><li>Tap <b>“⋯”</b> next to the address bar, then <b>“Share”</b>.</li><li>Tap <b>“More”</b> (the lines icon) in the share menu, or swipe the menu up.</li><li>Choose <b>“Add to Home Screen”</b>.</li><li>Keep <b>“Open as Web App”</b> on, then tap <b>“Add”</b>.</li></ol><p class="inapp-note">If the Share button is visible at the bottom of the screen (older versions), tap it and start from step 3.</p>');
  } else if (isAndroid()) {
    wrap.innerHTML = L('<ol><li>افتح الرابط في <b>Chrome</b>.</li><li>اضغط زر القائمة <b>(⋮)</b> أعلى الشاشة.</li><li>اختر <b>«إضافة إلى الشاشة الرئيسية»</b>، ثم <b>«تثبيت»</b>.</li></ol><p class="inapp-note">إن ظهر لك «تثبيت التطبيق» في القائمة مباشرةً فاختره.</p>', '<ol><li>Open the link in <b>Chrome</b>.</li><li>Tap the menu button <b>(⋮)</b> at the top.</li><li>Choose <b>“Add to Home screen”</b>, then <b>“Install”</b>.</li></ol><p class="inapp-note">If you see “Install app” in the menu, choose it directly.</p>');
  } else {
    wrap.innerHTML = L('<ol><li>في Chrome أو Edge اضغط أيقونة <b>التثبيت</b> في شريط العنوان.</li><li>أو من القائمة اختر <b>«تثبيت التطبيق»</b>.</li></ol>', '<ol><li>In Chrome or Edge, click the <b>install</b> icon in the address bar.</li><li>Or choose <b>“Install app”</b> from the menu.</li></ol>');
  }
  openSheet("تثبيت التطبيق", wrap);
}
async function installApp(){
  if (_installEvt) {
    _installEvt.prompt();
    try { await _installEvt.userChoice; } catch (e) {}
    _installEvt = null; renderInstallCard();
    return;
  }
  installSteps();
}

/* =========================================================
   👋 شاشة الترحيب لأول مرة
   ========================================================= */
const ONBOARD = [
  { ic: "quran",   t: "المصحف الشريف", d: "صفحات مصحف المدينة، مع تلاوة الشيخ الحصري وتفسير السعدي." },
  { ic: "azkar",   t: "الأذكار والسبحة", d: "أذكار الصباح والمساء والصلاة والنوم بعدّاد، وسبحة إلكترونية." },
  { ic: "hadith",  t: "الأحاديث النبوية", d: "أحاديث من صحيحي البخاري ومسلم، وصحيح البخاري كاملًا، مع رقم كل حديث." },
  { ic: "download", t: "يعمل بلا إنترنت", d: "بعد أول فتح يعمل التطبيق دون اتصال، عدا التلاوة الصوتية." }
];
function showOnboarding(force){
  try { if (!force && localStorage.getItem("onboarded") === "1") return; } catch (e) { return; }
  if (document.getElementById("onboard")) return;
  let i = 0;
  const o = document.createElement("div");
  o.id = "onboard"; o.className = "onboard";
  o.innerHTML = '<div class="ob-card"><div class="ob-ic"></div><h3 class="ob-t"></h3><p class="ob-d"></p>' +
    '<div class="ob-dots"></div><div class="ob-btns"><button class="ob-skip">تخطّي</button><button class="ob-next">التالي</button></div></div>';
  document.body.appendChild(o);
  const close = () => { try { localStorage.setItem("onboarded", "1"); } catch (e) {} o.remove(); };
  const draw = () => {
    const s = ONBOARD[i];
    o.querySelector(".ob-ic").innerHTML = icon(s.ic);
    o.querySelector(".ob-t").textContent = s.t;
    o.querySelector(".ob-d").textContent = s.d;
    o.querySelector(".ob-dots").innerHTML = ONBOARD.map((_, k) => '<span class="' + (k === i ? "on" : "") + '"></span>').join("");
    o.querySelector(".ob-next").textContent = i === ONBOARD.length - 1 ? "ابدأ" : "التالي";
  };
  o.querySelector(".ob-skip").onclick = close;
  o.querySelector(".ob-next").onclick = () => { if (i < ONBOARD.length - 1) { i++; draw(); } else close(); };
  draw();
}
setTimeout(() => { try { if (!String(location.hash).startsWith("#mushaf-")) showOnboarding(); } catch (e) {} }, 600);


/* =========================================================
   ✅ علامة إنجاز الأذكار اليوم على بطاقاتها (الرئيسية ومركز الأذكار)
   ========================================================= */
/* أوقات اليوم بالدقائق (من المواقيت المحفوظة، أو تقدير) */
function dayPrayerMins(){
  const p = getCachedPrayers() || {};
  const g = (k, d) => { const m = p[k] ? toMinutes(p[k]) : NaN; return isNaN(m) ? d : m; };
  return { Fajr: g("Fajr", 300), Dhuhr: g("Dhuhr", 720), Asr: g("Asr", 930), Maghrib: g("Maghrib", 1080), Isha: g("Isha", 1170) };
}
/* بداية الفترة الحالية لكل نوع من الأذكار (null = ليس وقته الآن) */
function azkarPeriod(key, now){
  now = now || new Date();
  const P = dayPrayerMins();
  const mins = now.getHours() * 60 + now.getMinutes();
  const at = (m, dayOff) => { const d = new Date(now); d.setDate(d.getDate() + (dayOff || 0)); d.setHours(Math.floor(m / 60), m % 60, 0, 0); return d.getTime(); };
  if (key === "morning") return mins >= P.Fajr && mins < P.Asr ? { start: at(P.Fajr) } : null;
  if (key === "evening") return mins >= P.Asr ? { start: at(P.Asr) } : mins < P.Fajr ? { start: at(P.Asr, -1) } : null;
  if (key === "sleep") return mins >= P.Maghrib ? { start: at(P.Maghrib) } : mins < P.Fajr ? { start: at(P.Maghrib, -1) } : { start: at(P.Fajr) };
  if (key === "prayer") {
    const names = { Fajr: "الفجر", Dhuhr: "الظهر", Asr: "العصر", Maghrib: "المغرب", Isha: "العشاء" };
    if (mins < P.Fajr) return { start: at(P.Isha, -1), name: names.Isha };
    let cur = "Fajr";
    ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"].forEach(k => { if (mins >= P[k]) cur = k; });
    return { start: at(P[cur]), name: names[cur] };
  }
  return null;
}
function azkarDoneNow(key){
  const d = lsJSON("azkarDoneAt", {}, isObj) || {};
  const per = azkarPeriod(key);
  return per && d[key] && d[key] >= per.start ? per : null;
}
/* ✅ علامة الإنجاز: تبقى حتى يدخل وقت الأذكار التالية ثم تختفي */
function markAzkarDone(){
  const sub = { morning: "قُرئت · حتى العصر", evening: "قُرئت · حتى الفجر", sleep: "قُرئت الليلة" };
  ["morning", "evening", "prayer", "sleep"].forEach(k => {
    const per = azkarDoneNow(k);
    const on = !!per;
    document.querySelectorAll('#home .home-tile[onclick="navigate(\'' + k + '\')"], #azkarHub .home-tile[onclick="navigate(\'' + k + '\')"]').forEach(t => {
      t.classList.toggle("is-done", on);
      let b = t.querySelector(".done-badge");
      if (on && !b) { b = document.createElement("span"); b.className = "done-badge"; b.setAttribute("aria-label", "أُنجزت"); b.innerHTML = icon("circle-check"); t.insertBefore(b, t.firstChild); }
      if (!on && b) b.remove();
      if (t.closest("#azkarHub")) {
        let n = t.querySelector(".done-note");
        if (on) {
          if (!n) { n = document.createElement("small"); n.className = "done-note"; t.appendChild(n); }
          n.textContent = k === "prayer" ? "قُرئت بعد صلاة " + per.name : sub[k];
        } else if (n) n.remove();
      }
    });
  });
}
/* 🔴 نقطة على «الأذكار» في الشريط السفلي إذا دخل وقت أذكار الصباح أو المساء ولم تُقرأ بعد */
function updateAzkarNavDot(){
  const btn = document.querySelector('#bottomNav button[data-tab="azkar"]');
  if (!btn) return;
  let dis = 0; try { dis = +localStorage.getItem("azkarDotOff") || 0; } catch (e) {}
  const due = ["morning", "evening"].some(k => { const per = azkarPeriod(k); return per && !azkarDoneNow(k) && dis < per.start; });
  let d = btn.querySelector(".nav-dot");
  if (due && !d) { d = document.createElement("span"); d.className = "nav-dot"; d.setAttribute("aria-label", "لم تُقرأ الأذكار بعد"); btn.appendChild(d); }
  if (!due && d) d.remove();
}
setInterval(() => { try { updateAzkarNavDot(); } catch (e) {} const h = location.hash.replace("#", ""); if (!h || h === "home" || h === "azkarHub") { try { markAzkarDone(); } catch (e) {} } }, 60000);
window.addEventListener("hashchange", () => setTimeout(() => { try { updateAzkarNavDot(); } catch (e) {} }, 60));
document.addEventListener("visibilitychange", () => { if (!document.hidden) try { updateAzkarNavDot(); } catch (e) {} });
document.addEventListener("visibilitychange", () => { if (!document.hidden) try { ensureTsbDay(); updateZikrToday(); } catch (e) {} });
// الضغط على «الأذكار» يُخفي النقطة حتى يدخل وقت الأذكار التالية
document.querySelector('#bottomNav button[data-tab="azkar"]')?.addEventListener("click", () => { try { localStorage.setItem("azkarDotOff", String(Date.now())); } catch (e) {} updateAzkarNavDot(); });
try { updateAzkarNavDot(); } catch (e) {}
window.addEventListener("hashchange", () => { const h = location.hash.replace("#", ""); if (h === "home" || h === "azkarHub" || !h) setTimeout(markAzkarDone, 50); });
try { markAzkarDone(); } catch (e) {}

/* =========================================================
   📴 شريط «دون اتصال»
   ========================================================= */
function updateNetBar(){
  const b = document.getElementById("netBar");
  if (b) b.classList.toggle("hidden", navigator.onLine !== false);
}
window.addEventListener("online", updateNetBar);
window.addEventListener("offline", updateNetBar);
try { updateNetBar(); } catch (e) {}

/* =========================================================
   ✨ حركة خفيفة عند الانتقال للذكر التالي
   ========================================================= */
var _azLastIdx = {};
function azkarNextAnim(key, idx){
  if (_azLastIdx[key] !== undefined && _azLastIdx[key] !== idx) {
    const box = document.getElementById(key + "ZikrBox");
    if (box) { box.classList.remove("zk-next"); void box.offsetWidth; box.classList.add("zk-next"); }
  }
  _azLastIdx[key] = idx;
}

/* إغلاق النافذة السفلية عند الانتقال لصفحة أخرى (مثل زر الرجوع في الجوال) */
window.addEventListener("hashchange", () => {
  const sh = document.getElementById("sheet");
  if (sh && !sh.classList.contains("hidden")) closeSheet();
});


/* =========================================================
   🔗 رابط مباشر لكل حديث
   ========================================================= */
function hadithLink(card){
  const rid = card && card.dataset.rid;
  if (!rid) return "";
  const [pg, cat, n] = rid.split(":");
  return location.origin + location.pathname + "#h-" + pg + "-" + cat + "-" + n;
}
function openHadithLink(pg, cat, n){
  const card = document.querySelector('.hadith-card[data-rid="' + pg + ":" + cat + ":" + n + '"]');
  if (!card) return;
  const top = card.getBoundingClientRect().top + window.scrollY - 90;
  window.scrollTo({ top, behavior: "auto" });
  card.classList.remove("link-hl"); void card.offsetWidth; card.classList.add("link-hl");
  setTimeout(() => card.classList.remove("link-hl"), 2600);
}

/* =========================================================
   🌙 القراءة الليلية في المصحف (الصورة كما هي، مع تخفيف الإضاءة حولها)
   ========================================================= */
function applyNightRead(){
  const on = localStorage.getItem("mushafNight") === "1";
  document.getElementById("mushafReader")?.classList.toggle("night-read", on);
  const b = document.getElementById("nightReadBtn");
  if (b) { b.classList.toggle("on", on); b.textContent = on ? "🌙 القراءة الليلية: مفعّلة" : "🌙 القراءة الليلية: متوقفة"; }
  const sel = document.getElementById("mushafNightSel");
  if (sel) sel.value = on ? "1" : "0";
}
function toggleNightRead(force){
  const on = typeof force === "boolean" ? force : localStorage.getItem("mushafNight") !== "1";
  try { localStorage.setItem("mushafNight", on ? "1" : "0"); } catch (e) {}
  applyNightRead();
  if (typeof showToast === "function") showToast(on ? "🌙 القراءة الليلية مفعّلة" : "أُوقفت القراءة الليلية");
}
try { applyNightRead(); } catch (e) {}

/* =========================================================
   🔎 اقتراحات عند عدم وجود نتائج في البحث
   ========================================================= */
let searchVocab = null;
function buildSearchVocab(){
  if (!searchIndex) searchIndex = buildSearchIndex();
  const m = new Map();
  searchIndex.forEach(it => it.n.split(/[^\u0621-\u064A]+/).forEach(w => { if (w.length >= 3) m.set(w, (m.get(w) || 0) + 1); }));
  return m;
}
function editDist(a, b, lim){
  if (Math.abs(a.length - b.length) > lim) return lim + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < best) best = cur[j];
    }
    if (best > lim) return lim + 1;
    prev = cur;
  }
  return prev[b.length];
}
function searchSuggestions(nq){
  if (!searchVocab) searchVocab = buildSearchVocab();
  const words = nq.split(" ").filter(Boolean);
  const out = [];
  if (words.length > 1) words.forEach(w => { if (w.length >= 3 && searchIndex.some(it => it.n.includes(w))) out.push(w); });
  const strip = w => w.replace(/^(وال|بال|فال|كال|لل|ال|و|ف|ب)(?=.{3,})/, "");
  words.forEach(w => {
    if (searchIndex.some(it => it.n.includes(w))) return;
    const base = strip(w), lim = base.length <= 5 ? 1 : 2;
    const cands = [];
    searchVocab.forEach((cnt, v) => {
      const vb = strip(v);
      if (vb.length < 3) return;
      const sub = vb.includes(base) && base.length >= 3;
      if (!sub && vb[0] !== base[0]) return;
      const d = sub ? 0.5 : editDist(base, vb, lim);
      if (d <= lim) cands.push([v, d, cnt]);
    });
    cands.sort((a, b) => a[1] - b[1] || b[2] - a[2]);
    cands.slice(0, words.length > 1 ? 3 : 5).forEach(([v]) => { const q = words.length > 1 ? v : words.map(x => x === w ? v : x).join(" "); if (!out.includes(q)) out.push(q); });
  });
  return out.slice(0, 6);
}
function searchQuranFor(q){
  const i = document.getElementById("homeSearch");
  if (!i) return;
  navigate("home"); i.value = q; runSearch(q); setTimeout(() => i.focus(), 80);
}


/* =========================================================
   👓 وضع كبار السن: خط أكبر وأزرار أكبر في كل التطبيق
   ========================================================= */
function applyElderMode(){
  const on = localStorage.getItem("elderMode") === "1";
  document.body.classList.toggle("elder", on);
  const sel = document.getElementById("elderModeSel");
  if (sel) sel.value = on ? "1" : "0";
}
function setElderMode(v){
  const on = v === "1" || v === true;
  try {
    if (on) {
      if (localStorage.getItem("elderMode") !== "1") localStorage.setItem("fontSizeBeforeElder", localStorage.getItem("fontSize") || "medium");
      localStorage.setItem("elderMode", "1");
      setFontSize("xlarge");
    } else {
      localStorage.setItem("elderMode", "0");
      setFontSize(localStorage.getItem("fontSizeBeforeElder") || "medium");
    }
    const fs = document.getElementById("fontSize");
    if (fs) fs.value = localStorage.getItem("fontSize") || "medium";
  } catch (e) {}
  applyElderMode();
  if (typeof showToast === "function") showToast(on ? "👓 وضع كبار السن مفعّل" : "أُوقف وضع كبار السن");
}
try { applyElderMode(); } catch (e) {}

/* =========================================================
   🕋 اتجاه القبلة
   ========================================================= */
// إزاحة الشمال المغناطيسي عن الجغرافي — النموذج المغناطيسي العالمي WMM2025 (NOAA/BGS)، صالح 2025–2030
const WMM_C=[-29351.8,0,12,0,-1410.8,4545.4,9.7,-21.5,-2556.6,0,-11.6,0,2951.1,-3133.6,-5.2,-27.7,1649.3,-815.1,-8,-12.1,1361,0,-1.3,0,-2404.1,-56.6,-4.2,4,1243.8,237.5,0.4,-0.3,453.6,-549.5,-15.6,-4.1,895,0,-1.6,0,799.5,278.6,-2.4,-1.1,55.7,-133.9,-6,4.1,-281.1,212,5.6,1.6,12.1,-375.6,-7,-4.4,-233.2,0,0.6,0,368.9,45.4,1.4,-0.5,187.2,220.2,0,2.2,-138.7,-122.9,0.6,0.4,-142,43,2.2,1.7,20.9,106.1,0.9,1.9,64.4,0,-0.2,0,63.8,-18.4,-0.4,0.3,76.9,16.8,0.9,-1.6,-115.7,48.8,1.2,-0.4,-40.9,-59.8,-0.9,0.9,14.9,10.9,0.3,0.7,-60.7,72.7,0.9,0.9,79.5,0,-0,0,-77,-48.9,-0.1,0.6,-8.8,-14.4,-0.1,0.5,59.3,-1,0.5,-0.8,15.8,23.4,-0.1,0,2.5,-7.4,-0.8,-1,-11.1,-25.1,-0.8,0.6,14.2,-2.3,0.8,-0.2,23.2,0,-0.1,0,10.8,7.1,0.2,-0.2,-17.5,-12.6,0,0.5,2,11.4,0.5,-0.4,-21.7,-9.7,-0.1,0.4,16.9,12.7,0.3,-0.5,15,0.7,0.2,-0.6,-16.8,-5.2,-0,0.3,0.9,3.9,0.2,0.2,4.6,0,-0,0,7.8,-24.8,-0.1,-0.3,3,12.2,0.1,0.3,-0.2,8.3,0.3,-0.3,-2.5,-3.3,-0.3,0.3,-13.1,-5.2,0,0.2,2.4,7.2,0.3,-0.1,8.6,-0.6,-0.1,-0.2,-8.7,0.8,0.1,0.4,-12.9,10,-0.1,0.1,-1.3,0,0.1,0,-6.4,3.3,0,0,0.2,0,0.1,-0,2,2.4,0.1,-0.2,-1,5.3,-0,0.1,-0.6,-9.1,-0.3,-0.1,-0.9,0.4,0,0.1,1.5,-4.2,-0.1,0,0.9,-3.8,-0.1,-0.1,-2.7,0.9,-0,0.2,-3.9,-9.1,-0,-0,2.9,0,0,0,-1.5,0,-0,-0,-2.5,2.9,0,0.1,2.4,-0.6,0,-0,-0.6,0.2,0,0.1,-0.1,0.5,-0.1,-0,-0.6,-0.3,0,-0,-0.1,-1.2,-0,0.1,1.1,-1.7,-0.1,-0,-1,-2.9,-0.1,0,-0.2,-1.8,-0.1,0,2.6,-2.3,-0.1,0,-2,0,0,0,-0.2,-1.3,0,-0,0.3,0.7,-0,0,1.2,1,-0,-0.1,-1.3,-1.4,-0,0.1,0.6,-0,-0,-0,0.6,0.6,0.1,-0,0.5,-0.1,-0,-0,-0.1,0.8,0,0,-0.4,0.1,0,-0,-0.2,-1,-0.1,-0,-1.3,0.1,-0,0,-0.7,0.2,-0.1,-0.1];
function magDeclination(lat,lon,year){
  const N=12,r=Math.PI/180,a=6378.137,b=6356.7523142,re=6371.2,dt=Math.max(-1,Math.min(6,year-2025));
  const g=[],h=[];for(let n=0;n<=N;n++){g.push(new Array(N+1).fill(0));h.push(new Array(N+1).fill(0));}
  let k=0;for(let n=1;n<=N;n++)for(let m=0;m<=n;m++){g[n][m]=WMM_C[k]+dt*WMM_C[k+2];h[n][m]=WMM_C[k+1]+dt*WMM_C[k+3];k+=4;}
  const ph=lat*r,a2=a*a,b2=b*b,sp=Math.sin(ph),cp=Math.cos(ph);
  const q=Math.sqrt(a2-(a2-b2)*sp*sp),q1=a2/q,q2=b2/q;
  const p=q1*cp,z=q2*sp,rr=Math.sqrt(p*p+z*z),st=z/rr,ct=p/rr;
  const P=[],dP=[];for(let n=0;n<=N;n++){P.push(new Array(N+1).fill(0));dP.push(new Array(N+1).fill(0));}
  P[0][0]=1;
  for(let n=1;n<=N;n++)for(let m=0;m<=n;m++){
    if(n===m){const f=n===1?1:Math.sqrt((2*n-1)/(2*n));P[n][m]=f*ct*P[n-1][m-1];dP[n][m]=f*(ct*dP[n-1][m-1]-st*P[n-1][m-1]);}
    else{const k1=(2*n-1)/Math.sqrt(n*n-m*m),k2=n>1?Math.sqrt(((n-1)*(n-1)-m*m))/Math.sqrt(n*n-m*m):0;
      P[n][m]=k1*st*P[n-1][m]-(n>1?k2*P[n-2][m]:0);dP[n][m]=k1*(st*dP[n-1][m]+ct*P[n-1][m])-(n>1?k2*dP[n-2][m]:0);}
  }
  let X=0,Y=0,Z=0;const lm=lon*r;
  for(let n=1;n<=N;n++){const ar=Math.pow(re/rr,n+2);
    for(let m=0;m<=n;m++){const cm=Math.cos(m*lm),sm=Math.sin(m*lm);
      X+=-ar*(g[n][m]*cm+h[n][m]*sm)*dP[n][m];
      Y+=ar*m*(g[n][m]*sm-h[n][m]*cm)*P[n][m]/(ct||1e-9);
      Z-=(n+1)*ar*(g[n][m]*cm+h[n][m]*sm)*P[n][m];}}
  const psi=Math.asin(st)-ph;
  const Xg=X*Math.cos(psi)-Z*Math.sin(psi);
  return Math.atan2(Y,Xg)/r;
}
const KAABA = { lat: 21.4225, lon: 39.8262 };
const qiblaState = { bearing: null, heading: null, on: false, aligned: false, decl: 0 };
function qiblaBearing(lat, lon){
  const r = Math.PI / 180;
  const p1 = lat * r, p2 = KAABA.lat * r, dl = (KAABA.lon - lon) * r;
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return (Math.atan2(y, x) / r + 360) % 360;
}
function getLastLoc(){ const p = getPlace(); return p && p.src !== "tz" ? p : null; }
function renderQibla(){
  const box = document.getElementById("qiblaBox");
  if (!box) return;
  const loc = getLastLoc();
  const info = document.getElementById("qiblaInfo");
  const btn = document.getElementById("qiblaBtn");
  if (!loc) {
    qiblaState.bearing = null;
    if (info) info.textContent = "اختر مدينتك أو استخدم موقعك لمعرفة اتجاه القبلة.";
    if (btn) { btn.textContent = "اختر مدينتك"; btn.onclick = qiblaLocate; }
    drawQibla();
    return;
  }
  qiblaState.bearing = qiblaBearing(loc.lat, loc.lon);
  try { const d = new Date(); const dec = magDeclination(loc.lat, loc.lon, d.getFullYear() + d.getMonth() / 12); qiblaState.decl = isFinite(dec) ? dec : 0; } catch (e) { qiblaState.decl = 0; }
  if (info) info.textContent = "القبلة على بُعد " + Math.round(qiblaState.bearing) + "° من الشمال باتجاه عقارب الساعة";
  if (btn) {
    btn.textContent = qiblaState.on ? "إيقاف البوصلة" : "تشغيل البوصلة";
    btn.onclick = qiblaState.on ? stopQiblaCompass : startQiblaCompass;
  }
  drawQibla();
}
function qiblaLocate(){ openPlaceSheet(); }
function drawQibla(){
  const dial = document.getElementById("qiblaDial");
  const needle = document.getElementById("qiblaNeedle");
  const st = document.getElementById("qiblaStatus");
  const h = qiblaState.heading;
  if (dial) dial.style.transform = "rotate(" + (h == null ? 0 : -h) + "deg)";
  if (needle) needle.style.display = qiblaState.bearing == null ? "none" : "";
  if (needle && qiblaState.bearing != null) needle.setAttribute("transform", "rotate(" + qiblaState.bearing + " 100 100)");
  let aligned = false;
  if (h != null && qiblaState.bearing != null) {
    const diff = Math.abs(((qiblaState.bearing - h) + 540) % 360 - 180);
    aligned = diff <= 5;
    if (st) st.textContent = aligned ? "أنت متّجه إلى القبلة" : "أدِر الجوال حتى يشير السهم إلى الأعلى (" + Math.round(diff) + "°)";
  } else if (st) st.textContent = qiblaState.bearing == null ? "" : (qiblaState.on ? "حرّك الجوال على شكل ٨ لمعايرة البوصلة…" : "ضع الجوال مستويًا ثم شغّل البوصلة، أو استخدم الدرجة أعلاه مع بوصلة أخرى.");
  document.getElementById("qiblaBox")?.classList.toggle("aligned", aligned);
  if (aligned && !qiblaState.aligned && navigator.vibrate) { try { navigator.vibrate(60); } catch (e) {} }
  qiblaState.aligned = aligned;
}
function onQiblaOrient(e){
  let h = null;
  if (typeof e.webkitCompassHeading === "number") h = e.webkitCompassHeading;
  else if (e.absolute && typeof e.alpha === "number") h = 360 - e.alpha;
  if (h == null) return;
  const so = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
  // البوصلة تعطي الشمال المغناطيسي في آيفون وأندرويد؛ نضيف الانحراف ليصبح شمالًا جغرافيًا
  qiblaState.heading = (h + so + (qiblaState.decl || 0) + 720) % 360;
  drawQibla();
}
function qiblaPermHelp(){
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const en = currentLang() === "en";
  const steps = ios ? (en ? [
    "Fully close Safari or the app, then open it again.",
    "Open Prayer times, tap “Start compass”, then choose “Allow”.",
    "If no prompt appears: Settings → Safari → Advanced → Website Data, delete quran-sunnah.github.io, then try again. Save a backup first, because this erases your progress.",
    "Also make sure “Compass Calibration” is on: Settings → Privacy & Security → Location Services → System Services."
  ] : [
    "أغلق Safari أو التطبيق تمامًا، ثم افتحه من جديد.",
    "افتح مواقيت الصلاة، واضغط «تشغيل البوصلة»، ثم اختر «سماح».",
    "إن لم يظهر طلب الإذن: الإعدادات ← Safari ← متقدم ← بيانات مواقع الويب، واحذف بيانات quran-sunnah.github.io ثم أعد المحاولة. احفظ نسخة احتياطية أولًا، لأن الحذف يمحو تقدّمك.",
    "وتأكد أن «معايرة البوصلة» مفعّلة: الإعدادات ← الخصوصية والأمان ← خدمات الموقع ← خدمات النظام."
  ]) : (en ? [
    "In your browser settings: Site settings → Motion sensors, and allow them for quran-sunnah.github.io.",
    "Or tap the lock icon next to the address → Permissions → Sensors → Allow.",
    "Then reload the page and tap “Start compass”."
  ] : [
    "في إعدادات المتصفح: إعدادات المواقع ← أجهزة الاستشعار الحركية، واسمح بها لموقع quran-sunnah.github.io.",
    "أو اضغط رمز القفل بجانب الرابط ← الأذونات ← أجهزة الاستشعار ← سماح.",
    "ثم أعد تحميل الصفحة واضغط «تشغيل البوصلة»."
  ]);
  const wrap = document.createElement("div");
  wrap.className = "qibla-help";
  const p = document.createElement("p");
  p.textContent = "المتصفح منع التطبيق من قراءة حساس البوصلة. لتفعيله:";
  const ol = document.createElement("ol");
  steps.forEach(t => { const li = document.createElement("li"); li.textContent = t; ol.appendChild(li); });
  const note = document.createElement("p");
  note.className = "tf-range";
  note.textContent = "إلى أن تفعّله، استخدم درجة القبلة الظاهرة مع تطبيق البوصلة في جوالك.";
  wrap.append(p, ol, note);
  openSheet("🧭 السماح باستخدام البوصلة", wrap);
}
async function startQiblaCompass(){
  try {
    if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
      const r = await DeviceOrientationEvent.requestPermission();
      if (r !== "granted") { qiblaPermHelp(); return; }
    }
  } catch (e) {}
  try {
    if (navigator.permissions && navigator.permissions.query) {
      const res = await Promise.all(["magnetometer", "accelerometer", "gyroscope"].map(n => navigator.permissions.query({ name: n }).then(x => x.state).catch(() => "granted")));
      if (res.includes("denied")) { qiblaPermHelp(); return; }
    }
  } catch (e) {}
  if (!("DeviceOrientationEvent" in window)) { alertSoft("جهازك لا يدعم البوصلة. استخدم درجة القبلة الظاهرة."); return; }
  qiblaState.on = true;
  window.addEventListener("deviceorientationabsolute", onQiblaOrient);
  window.addEventListener("deviceorientation", onQiblaOrient);
  renderQibla();
  setTimeout(() => {
    if (qiblaState.on && qiblaState.heading == null) {
      const st = document.getElementById("qiblaStatus");
      if (st) { st.innerHTML = ""; st.append("لم تصل قراءة من حساس البوصلة. "); const b = document.createElement("button"); b.type = "button"; b.className = "link-btn"; b.textContent = "كيف أفعّلها؟"; b.onclick = qiblaPermHelp; st.appendChild(b); }
    }
  }, 3500);
}
function stopQiblaCompass(){
  qiblaState.on = false; qiblaState.heading = null;
  window.removeEventListener("deviceorientationabsolute", onQiblaOrient);
  window.removeEventListener("deviceorientation", onQiblaOrient);
  renderQibla();
}
window.addEventListener("hashchange", () => { if (location.hash !== "#prayersTime" && qiblaState.on) stopQiblaCompass(); if (location.hash === "#prayersTime") renderQibla(); });
try { renderQibla(); } catch (e) {}

/* =========================================================
   🎧 متابعة الاستماع من آخر آية
   ========================================================= */
function getReciteLast(){
  const v = lsJSON("reciteLast", null, x => isObj(x) && x.s && x.a);
  return v && Date.now() - (v.t || 0) < 60 * 864e5 ? v : null;
}
function hideListenResume(){ document.getElementById("listenResume")?.classList.add("hidden"); }
function showListenResume(){
  const b = document.getElementById("listenResume");
  if (!b) return;
  const r = document.getElementById("mushafReader");
  const v = getReciteLast();
  // في ورد الحفظ والتدبّر أدوات الاستماع في شريط الورد، فلا تظهر «أكمل الاستماع» فوقه
  if (!v || recite.active || !r || r.classList.contains("hidden") || sessionStorage.getItem("listenResumeOff") || mushafCtx === "hifz" || mushafCtx === "tad") { b.classList.add("hidden"); return; }
  const sn = quranSurahs[v.s - 1] ? quranSurahs[v.s - 1].n : "";
  b.querySelector(".lr-txt").textContent = "أكمل الاستماع: سورة " + sn + "، الآية " + toArabicDigits(v.a);
  b.classList.remove("hidden");
  markLastListen(mushafPage);
}
/* تلوين الآية التي توقّف عندها الاستماع إن كانت في الصفحة المفتوحة */
async function markLastListen(p){
  const v = getReciteLast();
  if (!v || recite.active || ayahSel.picking || ayahSel.menu || tafsirState.open) return;
  try { if (sessionStorage.getItem("listenResumeOff")) return; } catch (e) {}
  try { await loadAyatData(); buildAyatIndex(); } catch (e) { return; }
  if (p !== mushafPage || recite.active || recite.index[v.s * 1000 + v.a] !== p) return;
  if (mushafMode() === "text" && document.getElementById("mrTxt")?.dataset.p !== String(p)) return;
  highlightAyah(v.s, v.a);
}
async function resumeListening(){
  const v = getReciteLast();
  if (!v) return;
  unlockReciteAudio();
  hideListenResume();
  try { await loadAyatData(); } catch (e) { if (typeof showToast === "function") showToast("تعذّر تحميل بيانات الآيات. تأكد من الاتصال."); return; }
  buildAyatIndex();
  recite.active = true;
  playAyah(v.s, v.a, false);
}
function dismissListenResume(){ try { sessionStorage.setItem("listenResumeOff", "1"); } catch (e) {} hideListenResume(); if (!recite.active) clearHighlight(); }
window.addEventListener("hashchange", () => { if (String(location.hash).startsWith("#mushaf-")) setTimeout(showListenResume, 400); });
setTimeout(() => { if (String(location.hash).startsWith("#mushaf-")) showListenResume(); }, 1200);

/* =========================================================
   📗 السور المحفوظة
   ========================================================= */
const SURAH_AYAT = [7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6];
function getHifzSurahs(){ return (lsJSON("hifzSurahs", [], isArr) || []).filter(n => n >= 1 && n <= 114); }
function hifzSurahsStats(){
  const l = getHifzSurahs();
  const ay = l.reduce((a, n) => a + SURAH_AYAT[n - 1], 0);
  return { n: l.length, ayat: ay, pct: Math.round(ay / 6236 * 1000) / 10 };
}
function hifzSurahsBlockHTML(){
  const st = hifzSurahsStats();
  return `<div class="hz-surahs">
    <div class="hz-s-top"><b>السور المحفوظة</b><small>${st.n ? (currentLang() === "en" ? st.n + (st.n === 1 ? " surah · " : " surahs · ") + st.ayat + (st.ayat === 1 ? " verse · " : " verses · ") + st.pct + "% of the Quran"
      : arCount(st.n, "سورة واحدة", "سورتان", "سور", "سورة") + " · " + arCount(st.ayat, "آية واحدة", "آيتان", "آيات", "آية") + " · " + numL(st.pct) + "٪ من القرآن") : "لم تحدّد بعد"}</small></div>
    <div class="kh-bar"><span style="width:${st.pct}%"></span></div>
    <button class="hz-s-btn" onclick="openHifzSurahs()">${st.n ? "تعديل السور المحفوظة" : "حدّد السور التي تحفظها"}</button>
  </div>`;
}
function openHifzSurahs(){
  const set = new Set(getHifzSurahs());
  const wrap = document.createElement("div");
  wrap.className = "hzs-sheet";
  const sum = document.createElement("p"); sum.className = "hzs-sum";
  const upd = () => { const ay = [...set].reduce((a, n) => a + SURAH_AYAT[n - 1], 0); sum.textContent = toArabicDigits(set.size) + " سورة · " + (Math.round(ay / 6236 * 1000) / 10) + "٪ من القرآن"; };
  const tools = document.createElement("div"); tools.className = "hzs-tools";
  const f = document.createElement("input"); f.type = "search"; f.placeholder = "ابحث عن سورة"; f.className = "mushaf-filter";
  const juzAmma = document.createElement("button"); juzAmma.className = "mini-btn"; juzAmma.textContent = "تحديد جزء عمّ";
  tools.append(juzAmma);
  const list = document.createElement("div"); list.className = "hzs-list";
  const boxes = [];
  quranSurahs.forEach((x, i) => {
    const n = i + 1;
    const l = document.createElement("label"); l.className = "hzs-item";
    const c = document.createElement("input"); c.type = "checkbox"; c.checked = set.has(n);
    c.onchange = () => { c.checked ? set.add(n) : set.delete(n); upd(); };
    const t = document.createElement("span"); t.textContent = toArabicDigits(n) + ". " + x.n;
    const a = document.createElement("small"); a.textContent = toArabicDigits(SURAH_AYAT[i]) + " آية";
    l.append(c, t, a); l.dataset.q = normAr(x.n);
    list.appendChild(l); boxes.push([n, c]);
  });
  f.oninput = () => { const q = normAr(f.value.trim()); list.querySelectorAll(".hzs-item").forEach(l => l.style.display = !q || l.dataset.q.includes(q) ? "" : "none"); };
  juzAmma.onclick = () => { boxes.forEach(([n, c]) => { if (n >= 78) { c.checked = true; set.add(n); } }); upd(); };
  const save = document.createElement("button"); save.className = "primary hzs-save"; save.textContent = "حفظ";
  save.onclick = () => {
    try { localStorage.setItem("hifzSurahs", JSON.stringify([...set].sort((a, b) => a - b))); } catch (e) {}
    closeSheet(); if (typeof showToast === "function") showToast("حُفظت السور المحفوظة");
    try { renderHifzCard(); } catch (e) {}
  };
  upd();
  wrap.append(sum, tools, list, save);
  openSheet("📗 السور المحفوظة", wrap);
}
(function(){
  const orig = renderHifzCard;
  renderHifzCard = async function(){
    await orig.apply(this, arguments);
    const box = document.getElementById("hifzCard");
    if (box && !box.querySelector(".hz-surahs")) box.insertAdjacentHTML("beforeend", hifzSurahsBlockHTML());
  };
})();


/* =========================================================
   ✨ زر «فضل السورة» داخل المصحف (من قسم فضائل السور فقط — الصحيحان)
   ========================================================= */
const SURAH_FADL_REFS = {
  1: ["(4474)", "(806)"],
  2: ["(806)", "(780)", "(810)", "(5009)"],
  18: ["(809)"],
  112: ["(5013)", "(811)", "(7375)"],
  113: ["(814)", "(5016)"],
  114: ["(814)", "(5016)"]
};
function surahFadlItems(n){
  const refs = SURAH_FADL_REFS[n];
  const sec = hsecById("quran");
  if (!refs || !sec) return [];
  return sec.items.map((it, i) => ({ it, i })).filter(x => refs.some(r => x.it.ref.includes(r)));
}
function surahsForFadl(p){
  // يظهر في أول صفحة من السورة فقط
  const set = new Map();
  quranSurahs.forEach((x, i) => { if (x.p === p) set.set(i + 1, x); });
  return [...set.keys()].filter(n => SURAH_FADL_REFS[n]).sort((a, b) => a - b);
}
function updateSurahFadl(p){
  const b = document.getElementById("surahFadlBtn");
  if (!b) return;
  const list = surahsForFadl(p);
  if (!list.length) { b.classList.add("hidden"); return; }
  const names = list.map(n => quranSurahs[n - 1].n);
  b.querySelector(".sf-txt").textContent = "فضل سورة " + names.join(" و");
  b.dataset.surahs = list.join(",");
  b.classList.remove("hidden");
}
function openSurahFadl(){
  const b = document.getElementById("surahFadlBtn");
  const list = (b && b.dataset.surahs ? b.dataset.surahs.split(",").map(Number) : []);
  const seen = new Set();
  const wrap = document.createElement("div");
  wrap.className = "sf-sheet";
  list.forEach(n => {
    surahFadlItems(n).forEach(({ it, i }) => {
      if (seen.has(i)) return; seen.add(i);
      const c = document.createElement("div");
      c.className = "sf-item";
      const t = document.createElement("p"); t.className = "hadith-text"; t.textContent = it.text;
      const r = document.createElement("div"); r.className = "hadith-source"; r.textContent = it.ref;
      c.append(t, r);
      wrap.appendChild(c);
    });
  });
  const more = document.createElement("button");
  more.className = "mini-btn"; more.textContent = "كل فضائل السور";
  more.onclick = () => { closeSheet(); closeMushaf(); setTimeout(() => navigate("fadail-suwar"), 50); };
  wrap.appendChild(more);
  const names = list.map(n => quranSurahs[n - 1].n);
  openSheet("✨ فضل سورة " + names.join(" و"), wrap);
}

/* تحديث التذكيرات كل دقيقة (للوقت المتبقي على الفجر) */
setInterval(() => { const h = location.hash.replace("#", ""); if (!h || h === "home") { try { renderOccasionBar(); } catch (e) {} } }, 60000);


/* =========================================================
   🕌 بطاقة الجمعة: كل ما يتعلق بيوم الجمعة في مكان واحد
   ========================================================= */
function openFridaySheet(isFriday){
  const wrap = document.createElement("div");
  wrap.className = "fri-sheet";
  const rows = [
    { ic:"quran", t:"سورة الكهف", s:"قراءتها في يوم الجمعة أو ليلتها", go: () => openMushaf(293) },
    remH({ ic:"heart", t:"الصلاة على النبي ﷺ" }, "dhikr", "(408)"),
    isFriday
      ? remH({ ic:"dua", t:"ساعة الإجابة يوم الجمعة" }, "jumuah", "(935)", "فيه ساعة")
      : remH({ ic:"dua", t:"فضل يوم الجمعة" }, "jumuah", "(854)"),
    { ic:"hadith", t:"أحاديث يوم الجمعة", s:"الغسل والتبكير والإنصات", go: () => navigate("fadail-jumuah") }
  ];
  rows.forEach(r => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "fri-row";
    b.innerHTML = '<span class="oc-ic">' + icon(r.ic) + '</span><span class="oc-tx"><b></b><small></small></span>';
    b.querySelector("b").textContent = r.t;
    b.querySelector("small").textContent = r.s;
    b.onclick = () => { closeSheet(); setTimeout(r.go, 60); };
    wrap.appendChild(b);
  });
  openSheet(isFriday ? "🕌 يوم الجمعة" : "🕌 ليلة الجمعة", wrap);
}

/* =========================================================
   📜 حديث اليوم حسب المناسبة: الجمعة ← أحاديث الجمعة، أيام الصيام ← أحاديث الصيام
   ========================================================= */
/* حديث اليوم في الأيام الخاصة (يُرجع null في الأيام العادية):
   رمضان: حديث مختلف لكل يوم بالترتيب (حتى في الجمعة) — يوم عرفة وما قبله — الجمعة — عشر ذي الحجة وأيام التشريق
   الصيام: أول اثنين من الشهر، وخميس من الأسبوع الثالث، ويوم ١٢ قبل الأيام البيض، ومواسمه (شوال، المحرم، تاسوعاء، آخر شعبان) */
const RAMADAN_DAYS = ["(1079)", "(1909)", "(760)", "صحيح البخاري (8)", "(1151)", "(1896)", "(1903)", "(233)", "(1897)", "(1923)",
  "(1096)", "(1921)", "(1918)", "(1957)", "(1954)", "(759)", "(1147)", "البخاري (6)", "(4998)", "(1863)",
  "(2024)", "(2026)", "(2027)", "(2017)", "(2015)", "(762)", "(1901)", "(2023)", "(1503)", "(1906)"];
function dailyRef(ref, txt){
  const it = allFadailItems().find(x => x.ref.includes(ref) && (!txt || txt.test(x.text)));
  return it ? { cat: it.cat, ...it } : null;
}
function dailyThemeOf(day, H0){
  const d = new Date(day * 86400000);
  const local = new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12);
  const wd = local.getDay();
  let H = H0 || null; if (!H) { try { H = hijriNum(local); } catch (e) {} }
  if (H && H.m === 9) return { kind: "ramadan", n: Math.min(H.d, 30) };
  if (H && H.m === 12 && H.d === 8) return { kind: "ref", ref: "(1162)", txt: /عرفة/ };
  if (H && H.m === 12 && H.d === 9) return { kind: "ref", ref: "(1348)" };
  if (wd === 5) return { kind: "sec", id: "jumuah", k: Math.floor(day / 7) };
  if (H && H.m === 12 && H.d <= 13) return { kind: "sec", id: "hajj", k: day };
  if (!H) return null;
  // v215: قبل أول يوم قد يُنهى عن صومه (٢٨ شعبان إذا كان الشهر ٢٩ يومًا)
  if (H.m === 8 && H.d >= 26 && H.d <= 28) return { kind: "ref", ref: "البخاري (1914)" };
  // v209: صيام النبي ﷺ في شعبان: أول الشهر وكل اثنين وخميس منه
  if (H.m === 8 && H.d >= 29) return null;
  if (H.m === 8 && (H.d === 1 || wd === 1 || wd === 4)) return { kind: "pool", refs: ["البخاري (1969)", "البخاري (1970)"], k: H.d };
  if (H.m === 10 && H.d === 2) return { kind: "ref", ref: "(1164)" };
  if (H.m === 1 && H.d === 1) return { kind: "ref", ref: "(1163)" };
  if (H.m === 1 && H.d === 9) return { kind: "ref", ref: "(1162)", txt: /عاشوراء/ };
  if (H.m === 10 && H.d === 1) return null;
  if (H.d === 12) return { kind: "pool", refs: ["(1979)", "(1981)"], k: H.m };
  if (wd === 1 && H.d <= 7) return { kind: "ref", ref: "(1162)", txt: /يوم الاثنين/ };
  if (wd === 4 && H.d >= 16 && H.d <= 22) return { kind: "pool", refs: ["(2840)", "(1896)", "(1151)"], k: H.m };
  return null;
}
function themedDailyHadith(){
  if (typeof fadail === "undefined") return null;
  const day = hadithDayNumber();
  const t = dailyThemeOf(day);
  if (!t) return null;
  if (t.kind === "ramadan") return dailyRef(RAMADAN_DAYS[(t.n - 1) % RAMADAN_DAYS.length]);
  if (t.kind === "ref") return dailyRef(t.ref, t.txt);
  if (t.kind === "pool") { const r = t.refs[((t.k % t.refs.length) + t.refs.length) % t.refs.length]; return dailyRef(r); }
  const sec = hsecById(t.id);
  if (!sec || !sec.items.length) return null;
  const pool = sec.items.filter(x => !dailySkipped(x));
  const n = pool.length; if (!n) return null;
  return { cat: sec.title, ...pool[((t.k % n) + n) % n] };
}
/* الأيام العادية: الحديث التالي بالترتيب، حتى تمر أحاديث القائمة كلها مرة واحدة ثم تبدأ من أولها.
   أيام المناسبات لا تأخذ دور حديث، بل يتأجل إلى اليوم العادي التالي */
const DAILY_EPOCH = 20454; // ١ يناير ٢٠٢٦
const _normalCount = new Map();
function hijriOfDay(x){
  const d = new Date(x * 86400000);
  try { return hijriNum(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12)); } catch (e) { return null; }
}
/* عدد الأيام العادية من البداية حتى اليوم: التاريخ الهجري يُحسب مرة كل شهر تقريبًا، والنتيجة تُحفظ فيكفي في الأيام التالية حساب الفرق */
function countNormal(from, to){
  let k = 0, H = null;
  for (let x = from; x < to; x++) {
    if (!H || H.d >= 29) H = hijriOfDay(x); else H = { y: H.y, m: H.m, d: H.d + 1 };
    if (!dailyThemeOf(x, H)) k++;
  }
  return k;
}
function normalDayNumber(day){
  if (_normalCount.has(day)) return _normalCount.get(day);
  let k;
  if (day >= DAILY_EPOCH) {
    let start = DAILY_EPOCH, base = 0;
    const saved = lsJSON("dailyNK", null, v => isObj(v) && typeof v.day === "number" && typeof v.k === "number");
    if (saved && saved.v === 1 && saved.day <= day && saved.day >= DAILY_EPOCH) { start = saved.day; base = saved.k; }
    k = base + countNormal(start, day);
    try { localStorage.setItem("dailyNK", JSON.stringify({ v: 1, day, k })); } catch (e) {}
  } else k = -countNormal(day, DAILY_EPOCH);
  _normalCount.set(day, k);
  return k;
}
function dailyStep(n){
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  let s = Math.max(1, Math.floor(n * 0.382));
  while (gcd(s, n) !== 1) s++;
  return s; // خطوة ثابتة تنقّل بين الأقسام وتمر على كل الأحاديث قبل التكرار
}


/* =========================================================
   🌙 بطاقات المواسم: رمضان وعشر ذي الحجة (روابط لأحاديث الصحيحين في التطبيق)
   ========================================================= */
function hadithRoute(cat, ref){
  cat = FADAIL_ALIAS[cat] || cat;
  const sec = hsecById(cat), pg = hpageOfCat(cat);
  const i = sec ? sec.items.findIndex(x => x.ref.includes(ref)) : -1;
  return i >= 0 ? "h-" + pg + "-" + cat + "-" + i : "fadail-" + cat;
}
function openSeasonSheet(kind, H){
  let title, rows;
  if (kind === "ramadan") {
    title = "🌙 رمضان";
    rows = [
      remH({ ic:"sun", t:"السحور" }, "siyam", "(1923)"),
      remH({ ic:"evening", t:"تعجيل الإفطار" }, "siyam", "(1957)"),
      remH({ ic:"star", t:"صيام رمضان" }, "siyam", "(760)"),
      remH({ ic:"prayer", t:"قيام رمضان" }, "siyam", "(759)")
    ];
    if (H && H.d >= 21) {
      rows.push(remH({ ic:"evening", t:"ليلة القدر" }, "siyam", "(2017)"));
      rows.push(remH({ ic:"prayer", t:"العشر الأواخر" }, "siyam", "(2024)"));
    }
    rows.push({ ic:"hadith", t:"أحاديث الصيام", s:"كل أحاديث القسم", go: () => navigate("fadail-siyam") });
  } else {
    title = H && H.d === 9 ? "🤲 يوم عرفة" : "✨ عشر ذي الحجة";
    rows = [
      remH({ ic:"sparkles", t:"العمل الصالح في عشر ذي الحجة" }, "hajj", "(969)"),
      remH({ ic:"leaf", t: H && H.d === 9 ? "صيام يوم عرفة (اليوم)" : "صيام يوم عرفة (٩ ذي الحجة)" }, "siyam", "(1162)", null, "fasting on the day of 'Arafa"),
      remH({ ic:"dua", t:"فضل يوم عرفة" }, "hajj", "(1348)"),
      { ic:"tasbeeh", t:"التكبير والتهليل والذكر", s:"الإكثار من ذكر الله في هذه الأيام", go: () => navigate("fadail-dhikr") },
      { ic:"hadith", t:"أحاديث الحج والعمرة", s:"كل أحاديث القسم", go: () => navigate("fadail-hajj") }
    ];
  }
  const wrap = document.createElement("div");
  wrap.className = "fri-sheet";
  rows.forEach(r => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "fri-row";
    b.innerHTML = '<span class="oc-ic">' + icon(r.ic) + '</span><span class="oc-tx"><b></b><small></small></span>';
    b.querySelector("b").textContent = r.t;
    b.querySelector("small").textContent = r.s;
    b.onclick = () => { closeSheet(); setTimeout(r.go, 60); };
    wrap.appendChild(b);
  });
  openSheet(title, wrap);
}

// خيار «اختر الذكر» في قائمة السبحة بالإنجليزية (أسماء الأذكار نفسها تبقى بالعربية)
try { if (typeof currentLang === "function" && currentLang() === "en") { const o = document.querySelector('#zikr option[value=""]'); if (o) o.textContent = "Choose a dhikr"; const f = [...document.querySelectorAll('#zikr option')].find(x => x.value === FREE_COUNTER); if (f) f.textContent = "Digital counter"; } } catch (e) {}

/* =========================================================
   📗 صحيح البخاري كاملًا: 97 كتابًا، كل كتاب في ملف يُحمَّل عند فتحه
   النص العربي كما في المصدر (بلا تشكيل)، والترجمة رابط إلى Sunnah.com فقط
   ========================================================= */
const BK = { index: null, books: {}, cur: null, shown: 0, list: [], focus: 0 };
const BK_PAGE = 40;
async function bkIndex(){
  if (BK.index) return BK.index;
  const r = await fetch("bukhari/index.json"); if (!r.ok) throw new Error("idx");
  BK.index = await r.json(); return BK.index;
}
async function bkBook(b){
  if (BK.books[b]) return BK.books[b];
  const r = await fetch("bukhari/" + String(b).padStart(2, "0") + ".json"); if (!r.ok) throw new Error("book");
  BK.books[b] = await r.json(); return BK.books[b];
}
function bkTitle(x){ return currentLang() === "en" ? x.e : x.t; }
async function renderBukhari(){
  const grid = document.getElementById("bkGrid"); if (!grid) return;
  let idx;
  try { idx = await bkIndex(); } catch (e) { showToast(tr("تعذّر تحميل صحيح البخاري، تحقّق من الاتصال")); return; }
  if (grid.dataset.lang !== currentLang()) {
    grid.innerHTML = "";
    idx.forEach(x => {
      const b = document.createElement("button"); b.type = "button"; b.className = "hisn-tile bk-tile";
      const t = document.createElement("span"); t.className = "ht-t"; t.textContent = bkTitle(x);
      if (currentLang() === "en") { t.dir = "ltr"; t.lang = "en"; }
      const n = document.createElement("small"); n.className = "bk-n"; n.textContent = x.f + "–" + x.l; n.dir = "ltr";
      b.append(t, n); b.onclick = () => { location.hash = "bukhari-" + x.b; };
      grid.appendChild(b);
    });
    grid.dataset.lang = currentLang();
  }
  const q = document.getElementById("bkSearch");
  if (q && !q.dataset.on) { q.dataset.on = "1"; let t; q.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => bkSearchRun(q.value), 300); }); }
}
function bkShowGrid(noNav){
  if (!noNav && location.hash !== "#bukhari") { location.hash = "bukhari"; return; }
  document.getElementById("bkBook").hidden = true;
  const s = document.getElementById("bkSearch");
  const searching = s && s.value.trim().length >= 2;
  document.getElementById("bkGrid").hidden = searching;
  document.getElementById("bkResults").hidden = !searching;
  document.getElementById("bkSearchInfo").hidden = !searching;
  document.querySelector("#bukhari .bk-search").hidden = false;
  document.querySelector("#bukhari .book-by").hidden = false;
}
function bkCard(n, text, bookNo, last){
  const card = document.createElement("div"); card.className = "hadith-card bk-card"; card.id = "bkh-" + n;
  const t = document.createElement("div"); t.className = "hadith-text bk-text"; t.textContent = text;
  const label = "صحيح البخاري (" + n + (last ? "–" + last : "") + ")";
  const r = document.createElement("div"); r.className = "hadith-source"; r.textContent = label;
  card.append(t, r);
  if (currentLang() === "en") {
    const a = document.createElement("a"); a.className = "bk-en"; a.href = "https://sunnah.com/bukhari:" + n; a.target = "_blank"; a.rel = "noopener";
    a.textContent = "🔗 Read the English translation on Sunnah.com"; a.dir = "ltr";
    card.appendChild(a);
  }
  const tools = document.createElement("div"); tools.className = "card-tools";
  const btn = document.createElement("button"); btn.type = "button"; btn.className = "mini-btn hadith-share"; btn.textContent = "📋 نسخ / مشاركة";
  const link = location.origin + location.pathname.replace(/index\.html$/, "") + "#bukhari-" + bookNo + "-" + n;
  btn.onclick = () => handleDuaCopy(text + "\n\n" + label + "\n\n" + link, "حديث نبوي");
  tools.appendChild(btn);
  tools.appendChild(makeImgBtn(() => ({ kind: "hadith", head: "حديث نبوي", text: text.replace(/\s+/g, " ").trim(), source: label })));
  tools.appendChild(makeStar({ text: text.replace(/\s+/g, " ").trim(), source: label, type: "حديث · صحيح البخاري" }));
  card.appendChild(tools);
  return card;
}
async function bkOpenBook(b, focusNum){
  let idx, list;
  try { idx = await bkIndex(); list = await bkBook(b); } catch (e) { showToast(tr("هذا الكتاب لم يُفتح من قبل، ويحتاج اتصالًا بالإنترنت أول مرة")); bkShowGrid(true); return; }
  const x = idx.find(i => i.b === b); if (!x) return;
  BK.cur = b; BK.list = list; BK.shown = 0;
  document.getElementById("bkGrid").hidden = true;
  document.getElementById("bkResults").hidden = true;
  document.getElementById("bkSearchInfo").hidden = true;
  document.querySelector("#bukhari .bk-search").hidden = true;
  document.querySelector("#bukhari .book-by").hidden = true;
  document.getElementById("bkBook").hidden = false;
  const h = document.getElementById("bkTitle");
  h.textContent = bkTitle(x); h.dir = currentLang() === "en" ? "ltr" : "rtl";
  const sm = document.createElement("small"); sm.className = "fs-count";
  sm.textContent = " " + (typeof fadailCountLabel === "function" ? fadailCountLabel(x.c) : x.c);
  h.appendChild(sm);
  document.getElementById("bkList").innerHTML = "";
  const fi = focusNum ? list.findIndex(h => h[0] === focusNum || (h[2] && focusNum > h[0] && focusNum <= h[2])) : -1;
  if (fi >= 0) focusNum = list[fi][0];
  const need = fi >= 0 ? Math.max(BK_PAGE, fi + 5) : BK_PAGE;
  bkMore(need);
  if (focusNum) setTimeout(() => { const el = document.querySelector("#bkList #bkh-" + focusNum); if (el) { el.scrollIntoView({ block: "start" }); el.classList.add("bk-focus"); } }, 350);
  else pageTop();
}
function bkMore(count){
  const box = document.getElementById("bkList"); if (!box) return;
  const end = Math.min(BK.list.length, BK.shown + (count || BK_PAGE));
  const frag = document.createDocumentFragment();
  for (let i = BK.shown; i < end; i++) frag.appendChild(bkCard(BK.list[i][0], BK.list[i][1], BK.cur, BK.list[i][2]));
  box.appendChild(frag); BK.shown = end;
  const more = document.getElementById("bkMore");
  more.hidden = BK.shown >= BK.list.length;
  more.textContent = tr("عرض المزيد") + " (" + (BK.list.length - BK.shown) + ")";
}
let bkAll = null, bkHits = [], bkHitShown = 0;
async function bkSearchRun(v){
  const info = document.getElementById("bkSearchInfo"), res = document.getElementById("bkResults"), grid = document.getElementById("bkGrid");
  const q = normAr(String(v || "").trim());
  if (q.length < 2) { info.hidden = true; res.hidden = true; res.innerHTML = ""; grid.hidden = false; return; }
  info.hidden = false; grid.hidden = true; res.hidden = false;
  if (!bkAll) {
    info.textContent = tr("جارٍ تحميل صحيح البخاري للبحث…");
    try {
      const idx = await bkIndex();
      const books = await Promise.all(idx.map(x => bkBook(x.b)));
      bkAll = [];
      books.forEach((L, i) => L.forEach(h => bkAll.push([h[0], h[1], idx[i].b, normAr(h[1]), h[2] || 0])));
    } catch (e) { info.textContent = tr("تعذّر تحميل صحيح البخاري، تحقّق من الاتصال"); return; }
  }
  const num = /^\d+$/.test(q) ? +q : 0;
  bkHits = bkAll.filter(h => num ? (h[0] === num || (h[4] && num > h[0] && num <= h[4])) : h[3].includes(q));
  bkHitShown = 0; res.innerHTML = "";
  info.textContent = bkHits.length ? tr("عدد الأحاديث: " + bkHits.length) : tr("لا توجد أحاديث بهذه الكلمة.");
  bkShowHits();
}
function bkShowHits(){
  const res = document.getElementById("bkResults");
  res.querySelector(".bk-more")?.remove();
  const end = Math.min(bkHits.length, bkHitShown + 30);
  for (let i = bkHitShown; i < end; i++) {
    const h = bkHits[i];
    const c = bkCard(h[0], h[1], h[2], h[4]); c.removeAttribute("id");
    const go = document.createElement("button"); go.type = "button"; go.className = "mini-btn bk-go";
    const bt = BK.index.find(x => x.b === h[2]);
    go.textContent = "📖 " + (bt ? bkTitle(bt) : "");
    go.onclick = () => { location.hash = "bukhari-" + h[2] + "-" + h[0]; };
    c.querySelector(".card-tools").prepend(go);
    res.appendChild(c);
  }
  bkHitShown = end;
  if (bkHitShown < bkHits.length) {
    const m = document.createElement("button"); m.type = "button"; m.className = "mini-btn bk-more";
    m.textContent = tr("عرض المزيد") + " (" + (bkHits.length - bkHitShown) + ")";
    m.onclick = bkShowHits; res.appendChild(m);
  }
}

/* v181: بطاقات صفحات الأذكار والمكتبة والأحاديث بارتفاع متساوٍ يملأ الشاشة،
   والمسافة بين آخر بطاقة والشريط السفلي مثل المسافة بين البطاقات */
const HUB_FIT = ["azkarHub", "library", "hadith"];
function hubFit(id){
  const v = document.getElementById(id);
  if (!v || v.classList.contains("hidden")) return;
  const tiles = [...v.querySelectorAll(":scope > .hub-tile")];
  if (!tiles.length) return;
  v.classList.remove("hub-2col"); v.style.paddingBottom = "";
  tiles.forEach(t => { t.style.height = ""; t.classList.remove("hub-fit", "hub-big"); });
  const nav = document.querySelector(".bottom-nav");
  const ns = nav ? getComputedStyle(nav) : null;
  const navTop = ns && ns.display !== "none" ? window.innerHeight - nav.offsetHeight - (parseFloat(ns.bottom) || 0) : window.innerHeight;
  const n = tiles.length;
  const tryCols = n === 4 ? [1, 2] : [1];
  for (const cols of tryCols) {
    v.classList.toggle("hub-2col", cols === 2);
    tiles.forEach(t => { t.style.height = ""; t.classList.add("hub-fit"); t.classList.remove("hub-big"); });
    const gap = parseFloat(getComputedStyle(v).rowGap) || 10;
    const top = tiles[0].getBoundingClientRect().top + window.scrollY;
    // v209: صفحة الأحاديث بثلاث بطاقات تأخذ حجم بطاقات الصفحات ذات الأربع، ويبقى مكان الرابعة فارغًا
    const rows = Math.ceil((id === "hadith" ? Math.max(n, 4) : n) / cols);
    const h = Math.floor((navTop - gap - top - gap * (rows - 1)) / rows);
    const need = Math.max(...tiles.map(t => t.scrollHeight)) + 4;
    // v216: بطاقات الأحاديث بلا رمز، فنحسب لها مكان رمز بطاقات المكتبة لتأخذ التخطيط نفسه في كل المقاسات
    const needAll = id === "hadith" ? need + 40 : need;
    if (h < needAll) continue;
    const H = Math.min(h, 260);
    v.style.paddingBottom = "0px";
    tiles.forEach(t => { t.style.height = H + "px"; if (H >= 120) t.classList.add("hub-big"); });
    // تأكيد أخير: لا تمرير للصفحة
    const over = document.documentElement.scrollHeight - window.innerHeight;
    if (over > 0) tiles.forEach(t => { t.style.height = (H - Math.ceil(over / rows)) + "px"; });
    return;
  }
  // الشاشة أقصر من أن تتسع: تبقى البطاقات بحجمها العادي في عمود واحد
  v.classList.remove("hub-2col"); v.style.paddingBottom = "";
  tiles.forEach(t => { t.style.height = ""; t.classList.remove("hub-fit", "hub-big"); });
}
function hubFitAll(){ HUB_FIT.forEach(hubFit); }
window.addEventListener("resize", () => { clearTimeout(hubFitAll._t); hubFitAll._t = setTimeout(hubFitAll, 120); });

/* v186: عدد الأحاديث تحت كل قسم في صفحة «أحاديث من الصحيحين» */
function fillHubCounts(){
  try {
    const src = Object.fromEntries(HSRC());
    document.querySelectorAll("[data-hcount]").forEach(el => {
      const n = (src[el.dataset.hcount] || []).reduce((a, c) => a + c.items.length, 0);
      if (n) el.textContent = tr(fadailCountLabel(n));
    });
  } catch (e) {}
}
fillHubCounts();
