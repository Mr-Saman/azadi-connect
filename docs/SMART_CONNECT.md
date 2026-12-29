# Smart Connect and auto failover

Open **Settings** on desktop or the **Connect** screen on Android after adding at least two profiles. Both switches default to off. Change them while disconnected. Your manually selected profile remains the preferred profile. The dashboard identifies the active route separately.

1. Smart Connect checks the selected profile and up to five more compatible profiles in list order. Desktop keeps each subscription separate. Manual imports form a separate pool. Android uses the local imported list. Only enable the switches if you trust all eligible profiles. Profiles with their own DNS, WireGuard peers or OpenVPN endpoints retain their manual configuration.
2. Each route is tested through the VPN outbound against Cloudflare trace and Google’s 204 endpoint over HTTPS. Both services can observe the exit IP. The route with more successful responses wins. Average response time breaks ties, followed by list order. This measures HTTPS latency and availability. It does not benchmark bandwidth.
3. Auto failover waits for two consecutive failed health checks before looking for a responding alternative. Each check can try both HTTPS targets. The interval is approximately 25 seconds plus request time. The selector changes inside the existing TUN and can interrupt open streams. No successful alternative means the existing route stays selected while checks continue. An engine crash still requires reconnecting. Use the OS network lock where appropriate.
4. The globe uses a country reference point from public-domain Natural Earth data. The exit country comes from a Cloudflare trace request sent through the VPN. The marker is approximate and no GPS permission is needed. Drag the globe to rotate it. On desktop, press Home or double-click to return to the exit.
5. The charts show the last 40 counter samples from the local network engine. A falling counter starts a new baseline. In split mode the engine can also count connections routed directly. The troubleshooting hint is based on the failed stage. Review the diagnostics before sharing them.

## Android shortcuts

Long-press the home screen and choose **Widgets → Azadi Connect**. To add the tile, edit Quick Settings and drag **Azadi Connect** into the active area. Choose your profile and routing mode in the app first. Accept the system VPN prompt when requested. Neither shortcut changes the selected apps or bypasses consent.

## راهنمای فارسی

در دسکتاپ از **تنظیمات** و در اندروید از صفحهٔ **اتصال** پس از افزودن دو پروفایل، اتصال هوشمند و جابه‌جایی خودکار را جداگانه فعال کن. هر دو در ابتدا خاموش‌اند. فقط وقتی فعالشان کن که به همهٔ مسیرهای واجد شرایط اعتماد داری.

پروفایل انتخابی و حداکثر پنج پروفایل سازگار با درخواست HTTPS به Cloudflare و Google آزمایش می‌شوند. در دسکتاپ اشتراک‌ها مستقل‌اند و ورودی‌های دستی یک گروه جدا هستند. در اندروید فهرست محلی مبناست. اول تعداد پاسخ‌های موفق و سپس میانگین تأخیر مقایسه می‌شود. پروفایل دارای DNS اختصاصی، WireGuard و OpenVPN دستی می‌ماند.

پس از دو بررسی ناموفق، جابه‌جایی خودکار مسیر دیگری را داخل همان تونل امتحان می‌کند. این کار ممکن است جریان‌های باز را قطع کند. اگر جایگزین سالمی نباشد، برنامه مسیر قبلی را نگه می‌دارد و بررسی ادامه می‌یابد. در صورت توقف خود موتور، دوباره متصل شو. این قابلیت جای قفل شبکه را نمی‌گیرد.

نقشه کشور تقریبی خروجی را نشان می‌دهد. نمودار از ۴۰ نمونهٔ اخیر شمارنده‌های موتور ساخته می‌شود و در مسیریابی تفکیک‌شده ممکن است شامل ترافیک مستقیم هم باشد. پیشنهاد رفع خطا بر اساس مرحله‌ای است که در آن اتصال متوقف شده است.

برای دسترسی سریع در اندروید، از فهرست ویجت‌های صفحهٔ اصلی یا ویرایش پنل تنظیمات سریع، Azadi Connect را اضافه کن. اگر مجوز VPN لازم باشد، اندروید آن را درخواست می‌کند.
