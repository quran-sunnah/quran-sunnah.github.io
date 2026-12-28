/* صفحات تعريفية: زر «ثبّت التطبيق» يتعرّف على نوع الجهاز والمتصفح */
(function () {
  // حماية من عرض الصفحة داخل إطار في موقع آخر
  if (window.top !== window.self) { try { window.top.location.replace(window.location.href); } catch (e) { document.documentElement.style.display = "none"; } }
  var ua = navigator.userAgent || "";
  var isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var isAndroid = /android/i.test(ua);
  var inApp = /FBAN|FBAV|FB_IAB|Instagram|Line\/|Twitter|Snapchat|TikTok|musical_ly|Bytedance|MicroMessenger|WhatsApp|Telegram|GSA\/|; wv\)/i.test(ua);
  var standalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  var evt = null;
  var EN = document.documentElement.lang === "en";
  function L(ar, en) { return EN ? en : ar; }
  var appUrl = location.origin + location.pathname.replace(/[^\/]*$/, "");

  // تسجيل ملف التخزين يجعل الموقع قابلًا للتثبيت من أي صفحة
  if ("serviceWorker" in navigator && /^https?:/.test(location.protocol)) {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }

  var box = document.getElementById("installBox");
  if (!box) return;
  if (standalone) { box.hidden = true; return; }
  if (isIOS || isAndroid || inApp) box.hidden = false;

  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); evt = e; box.hidden = false; });
  window.addEventListener("appinstalled", function () { box.hidden = true; });

  function sheet(html) {
    var o = document.createElement("div");
    o.className = "ls-overlay";
    o.innerHTML = '<div class="ls-sheet" role="dialog" aria-modal="true" aria-label="' + L("تثبيت التطبيق", "Install the app") + '"><button type="button" class="ls-x" aria-label="' + L("إغلاق", "Close") + '">✕</button><h3>' + L("تثبيت التطبيق", "Install the app") + '</h3>' + html + '</div>';
    o.addEventListener("click", function (e) { if (e.target === o || e.target.classList.contains("ls-x")) o.remove(); });
    document.body.appendChild(o);
    return o;
  }
  function copy(text, btn) {
    var done = function () { btn.textContent = L("تم النسخ ✓", "Copied ✓"); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, function () {});
    else { var t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); done(); } catch (e) {} t.remove(); }
  }

  box.querySelector(".ib-go").addEventListener("click", function () {
    if (evt) { evt.prompt(); evt.userChoice.then(function () { evt = null; }, function () {}); return; }
    var html;
    if (inApp) {
      html = L('<p>فتحت الرابط من داخل تطبيق آخر، وهذا المتصفح لا يسمح بالتثبيت. افتح الرابط في ' + (isIOS ? "<b>Safari</b>" : "<b>Chrome</b>") + ' ثم ثبّت التطبيق.</p>',
               '<p>You opened this link inside another app, and its browser cannot install apps. Open the link in ' + (isIOS ? "<b>Safari</b>" : "<b>Chrome</b>") + ', then install.</p>') +
        (isIOS ? L('<ol><li>اضغط <b>«…»</b> أو زر المشاركة.</li><li>اختر <b>«فتح في Safari»</b> أو «فتح في المتصفح».</li></ol>', '<ol><li>Tap <b>…</b> or the Share button.</li><li>Choose <b>Open in Safari</b> or Open in browser.</li></ol>')
               : L('<ol><li>اضغط «فتح في Chrome» بالأسفل.</li><li>أو اضغط <b>⋮</b> ثم «فتح في المتصفح».</li></ol>', '<ol><li>Tap “Open in Chrome” below.</li><li>Or tap <b>⋮</b>, then Open in browser.</li></ol>')) +
        '<div class="ls-btns">' + (isAndroid ? '<a class="ls-go" href="intent://' + appUrl.replace(/^https?:\/\//, "") + '#Intent;scheme=https;package=com.android.chrome;end">' + L("فتح في Chrome", "Open in Chrome") + '</a>' : '') +
        '<button type="button" class="ls-copy">' + L("نسخ الرابط", "Copy link") + '</button></div>';
    } else if (isIOS) {
      html = L('<ol><li>اضغط زر <b>المشاركة</b> (مربع فيه سهم للأعلى)، أو <b>«…»</b> ثم «مشاركة».</li><li>اختر <b>«إضافة إلى الشاشة الرئيسية»</b> ثم <b>«إضافة»</b>.</li></ol><p class="ls-note">يعمل في Safari، وفي Chrome على الإصدارات الحديثة.</p>',
               '<ol><li>Tap the <b>Share</b> button (a square with an up arrow), or <b>…</b> then Share.</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol><p class="ls-note">Works in Safari, and in recent versions of Chrome.</p>');
    } else if (isAndroid) {
      html = L('<ol><li>افتح قائمة المتصفح <b>⋮</b>.</li><li>اختر <b>«تثبيت التطبيق»</b> أو <b>«إضافة إلى الشاشة الرئيسية»</b>.</li></ol>',
               '<ol><li>Open the browser menu <b>⋮</b>.</li><li>Choose <b>Install app</b> or <b>Add to Home screen</b>.</li></ol>');
    } else {
      html = L('<ol><li>في Chrome أو Edge اضغط أيقونة <b>التثبيت</b> في نهاية شريط العنوان.</li><li>أو افتح القائمة ثم <b>«تثبيت التطبيق»</b>.</li></ol>',
               '<ol><li>In Chrome or Edge, click the <b>Install</b> icon at the end of the address bar.</li><li>Or open the menu, then <b>Install app</b>.</li></ol>');
    }
    var o = sheet(html);
    var c = o.querySelector(".ls-copy");
    if (c) c.addEventListener("click", function () { copy(appUrl, c); });
  });
})();
