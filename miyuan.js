/* 觅沅臻品 · 广告任务共享奖励图
   结构、数字与动效编排全部由本脚本生成，无外部依赖。
   页面文案已声明「结构示意」，这里只负责把 5 的幂次关系渲染出来，
   不写入任何收益承诺、不读取也不保存任何用户数据。

   三条纪律：
   1. 只用 transform / opacity / box-shadow 做动效，不碰布局属性；
   2. 脚本没跑或没有 IntersectionObserver 时，页面仍是完整可读的静态页；
   3. 数字先渲染终值，只有确认要播动画时才归零重数。 */
(function () {
  /* 是否播放入场与计数：不看 prefers-reduced-motion（本页动效为品牌方明确要求），
     只用 IntersectionObserver 能力兜底 */
  var animate = "IntersectionObserver" in window;

  var fmtMoney = function (v) {
    return v.toLocaleString("zh-CN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };
  var fmtInt = function (v) {
    return v.toLocaleString("zh-CN");
  };
  var pad2 = function (n) {
    return n < 10 ? "0" + n : String(n);
  };

  /* ---------- 左栏：向上 9 层 ----------
     --mi-i 是自下而上的序号（第 1 层 = 0），CSS 拿它做错峰延迟，
     青光从第 1 层依次亮到第 9 层。 */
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

  /* ---------- 九层明细：斜切编号列表 ---------- */
  var list = document.getElementById("miLayerList");
  if (!list) return;

  /* 参与滚动计数的数字节点：{ el, to, fmt } */
  var counters = [];
  var totalPeople = 0;
  var totalMoney = 0;

  for (var k = 1; k <= 9; k++) {
    /* 每层 5 人拓展：第 k 层人数 = 5^k，收益 = 人数 × 0.10 元 */
    var people = Math.pow(5, k);
    var money = people * 0.1;
    totalPeople += people;
    totalMoney += money;

    var li = document.createElement("li");
    li.className = "mi-layer";
    li.innerHTML =
      '<span class="mi-badge" aria-hidden="true"><i>' + pad2(k) + "</i></span>" +
      '<span class="mi-layer-main">' +
      '<span class="mi-layer-name">第 ' + k + " 层</span>" +
      '<span class="mi-layer-sub">' + fmtInt(people) + " 人 · 5<sup>" + k + "</sup> × 0.10</span>" +
      "</span>" +
      '<span class="mi-layer-val"><span class="mi-num">' +
      fmtMoney(money) +
      "</span><small>元</small></span>";
    list.appendChild(li);

    counters.push({ el: li.querySelector(".mi-num"), to: money, fmt: fmtMoney });
  }

  /* ---------- 合计块 ---------- */
  var totalMoneyEl = document.querySelector(".mi-total-num .mi-num");
  var totalPeopleEl = document.querySelector(".mi-total-sub .mi-num");
  if (totalMoneyEl) {
    totalMoneyEl.textContent = fmtMoney(totalMoney);
    counters.push({ el: totalMoneyEl, to: totalMoney, fmt: fmtMoney });
  }
  if (totalPeopleEl) {
    totalPeopleEl.textContent = fmtInt(totalPeople);
    counters.push({ el: totalPeopleEl, to: totalPeople, fmt: fmtInt });
  }

  /* ---------- 金额滚动计数（900ms，easeOutCubic） ----------
     要播放时先把数字归零，否则会先看到终值再跳回 0 再数上去 */
  if (animate) {
    counters.forEach(function (c) {
      c.el.textContent = c.fmt(0);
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
        c.el.textContent = c.fmt(c.to * eased);
      });
      if (p < 1) window.requestAnimationFrame(step);
    }
    window.requestAnimationFrame(step);
  }

  /* ---------- 滚动入场 ----------
     区块由脚本统一加 .mi-reveal（CSS 里是透明+下沉），进入视口再加 is-in。
     脚本失效时页面依然是完全可见的静态页。 */
  var blocks = document.querySelectorAll("#main .mi-block");
  if (!blocks.length || !animate) return;

  Array.prototype.forEach.call(blocks, function (el) {
    el.classList.add("mi-reveal");
  });

  var counted = false;
  var io = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in");
        /* 金额在明细区第一次进入视口时才开始跳，滚回来不重复播 */
        if (entry.target.id === "miLayers" && !counted) {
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
