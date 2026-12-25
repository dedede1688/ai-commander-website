/* 先锋券活动唯一配置源。
   首页首屏防闪（index.html head 内联脚本）、首页状态（landing.js）、活动页状态（xianfeng.js）
   都从这里读截止时间，不再各自维护副本。
   业务截止：北京时间 2026-11-30 24:00 = UTC 2026-11-30 16:00:00。
   用 UTC 时间戳，避免访问者设备时区造成提前或延后关闭。 */
window.XIANFENG_CONFIG = {
  deadline: Date.UTC(2026, 10, 30, 16, 0, 0),
};
