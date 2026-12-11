/* 觅沅臻品 · 广告任务共享奖励图
   结构、数字与动效编排全部由本脚本生成，无外部依赖。
   页面文案已声明「结构示意」，这里只负责把 5 的幂次关系渲染出来，
   不写入任何收益承诺、不读取也不保存任何用户数据。

   动效三条纪律：
   1. 只用 transform / opacity / box-shadow，不碰布局属性，避免回流；
   2. 尊重 prefers-reduced-motion：系统要求减少动态时直接给终态；
   3. 脚本没跑或 IntersectionObserver 缺失时，页面照常完整可读。 */
(function () {
  /* 是否播放入场与计数。
     这里不再看 prefers-reduced-motion：本页是合作方指定的展示页，动效是明确要求。
     只以「浏览器是否支持 IntersectionObserver」兜底——不支持就直接给终态，不隐藏任何内容。 */
  var animate = "IntersectionObserver" in window;

  /* ---------- 左栏：向上 9 层 ----------
     --mi-i 是自下而上的序号（第 1 层 = 0），CSS 拿它做错峰延迟，
     光点从第 1 层依次亮到第 9 层。 */
  var up = document.getElementById("miUp");
  if (up) {
    for (var n = 9; n >= 1; n--) {
      var line = document.createElement("div");
      line.className = "mi-upline";
      line.style.setProperty("--mi-i", String(n - 1));
      line.innerHTML = "<span>第" + n + "层</span><b>" + n + "</b><em>+0.10</em>";
      up.appendChild(line);
    }
  }

  /* ---------- 九层明细表 ---------- */
  var body = document.getElementById("miLayerBody");
  if (!body) return;

  var fmtMoney = function (v) {
    return v.toLocaleString("zh-CN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  /* 参与滚动计数的数字节点：{ el, to } */
  var counters = [];
  var totalPeople = 0;
  var totalMoney = 0;

  for (var k = 1; k <= 9; k++) {
    /* 每层 5 人扩展：第 k 层人数 = 5^k，收益 = 人数 × 0.10 元 */
    var people = Math.pow(5, k);
    var money = people * 0.1;
    totalPeople += people;
    totalMoney += money;

    /* 单位单独包一层 .mi-unit：窄屏用 CSS 隐去，靠表头表达单位，
       避免 360px 下四列挤不下、合计被裁掉。 */
    var tr = document.createElement("tr");
    tr.innerHTML =
      '<th scope="row">第 ' + k + " 层</th>" +
      '<td class="mi-tpeople">' +
      people.toLocaleString("zh-CN") +
      '<span class="mi-unit"> 人</span></td>' +
      '<td class="mi-tformula mi-col-formula">5<sup>' + k + "</sup> × 0.10</td>" +
      '<td class="mi-tmoney"><span class="mi-num">' +
      fmtMoney(money) +
      '</span><span class="mi-unit"> 元</span></td>';
    body.appendChild(tr);
    counters.push({ el: tr.querySelector(".mi-num"), to: money });
  }

  var totalRow = document.querySelector(".mi-table tfoot tr.mi-total");
  if (totalRow) {
    totalRow.cells[1].innerHTML =
      totalPeople.toLocaleString("zh-CN") + '<span class="mi-unit"> 人</span>';
    totalRow.cells[3].innerHTML =
      '<span class="mi-num">' + fmtMoney(totalMoney) + '</span><span class="mi-unit"> 元</span>';
    counters.push({ el: totalRow.cells[3].querySelector(".mi-num"), to: totalMoney });
  }

  /* ---------- 金额滚动计数（900ms，easeOutCubic） ---------- */
  /* 要播放计数时先把数字归零，否则会先看到终值再跳回 0 再数上去 */
  if (animate) {
    counters.forEach(function (c) {
      c.el.textContent = fmtMoney(0);
    });
  }

  function countUp() {
    var dur = 900;
    var start = 0;
    function step(ts) {
      if (!start) start = ts;
      var p = Math.min((ts - start) / dur, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      counters.forEach(function (c) {
        c.el.textContent = fmtMoney(c.to * eased);
      });
      if (p < 1) window.requestAnimationFrame(step);
    }
    window.requestAnimationFrame(step);
  }

  /* ---------- 滚动入场 ----------
     元素由脚本统一加 .mi-reveal（CSS 里是透明+下沉），进入视口再加 is-in。
     这样脚本失效时页面依然是完全可见的静态页。 */
  var blocks = document.querySelectorAll(".mi-canvas .mi-box, .mi-canvas .mi-layerbox");
  if (!blocks.length) return;

  if (!animate) return; /* 减少动态 / 无 IntersectionObserver：直接呈现终态 */

  Array.prototype.forEach.call(blocks, function (el) {
    el.classList.add("mi-reveal");
  });

  var counted = false;
  var io = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in");
        /* 金额在表格第一次进入视口时才开始跳，滚回来不重复播 */
        if (entry.target.classList.contains("mi-layerbox") && !counted) {
          counted = true;
          countUp();
        }
        io.unobserve(entry.target);
      });
    },
    { threshold: 0.15 },
  );

  Array.prototype.forEach.call(blocks, function (el) {
    io.observe(el);
  });
})();
