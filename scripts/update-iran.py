"""Maintainer tool. Review the diff before shipping any new direct routes."""
from datetime import datetime, timezone
from hashlib import sha256
from ipaddress import ip_network, collapse_addresses
from pathlib import Path
from subprocess import check_output
from tempfile import TemporaryDirectory
import json

root = Path(__file__).resolve().parents[1]


def snapshot(folder, repo, filename):
    url = f'https://github.com/ipverse/{repo}'
    base = Path(folder) / repo
    check_output(['git', 'clone', '--no-checkout', '--depth=1', url+'.git', base])
    def git(*args):
        return check_output(['git', '-C', base, *args])
    revision, timestamp = git('log','-1','--format=%H %cI').decode().split()
    date = datetime.fromisoformat(timestamp).astimezone(timezone.utc).isoformat()
    raw = git('show', 'HEAD:country/ir/'+filename)
    source = json.loads(raw)
    if source['countryCode'] != 'IR' or source['exportMode'] != 'aggregated':
        raise ValueError('Unexpected dataset')
    networks = {}
    for family, minimum, limit in [(4, 1000, 12), (6, 300, 24)]:
        nets = [ip_network(s) for s in source['prefixes']['ipv'+str(family)]]
        if (not minimum <= len(nets) <= 10000 or len(list(collapse_addresses(nets))) != len(nets)
                or any(n.version != family or not n.is_global or n.is_multicast or n.prefixlen < limit for n in nets)):
            raise ValueError('Invalid, overlapping or unexpectedly broad ranges')
        networks[family] = nets
    total = sum(n.num_addresses for n in networks[4])
    if not 9000000 <= total <= 13000000:
        raise ValueError('Unexpected IPv4 coverage')
    link = f'{url}/blob/{revision}/country/ir/{filename}'
    row = f'| [{repo}]({link}) | {date} | {len(networks[4]):,} | {total:,} | {len(networks[6]):,} |'
    return dict(date=date[:10], revision=revision, sha256=sha256(raw).hexdigest(),
                ipv4=list(map(str, networks[4])), ipv6=list(map(str, networks[6]))), row


with TemporaryDirectory() as directory:
    geo, geo_row = snapshot(directory, 'geo-ip-blocks', 'ir.json')
    registry, rir_row = snapshot(directory, 'country-ip-blocks', 'aggregated.json')

report = f"""# فهرست مقصدهای ایران

| منبع و نسخهٔ دقیق | زمان ثبت به UTC | شبکه‌های IPv4 | نشانی‌های IPv4 | شبکه‌های IPv6 |
| --- | --- | ---: | ---: | ---: |
{geo_row}
{rir_row}

هر دو مجموعهٔ روزانهٔ [IPverse](https://github.com/ipverse) با مجوز CC0 عرضه می‌شوند.
برای مسیر مستقیم، فقط ردیف اول در [فهرست محلی](../app/data/iran.json) ذخیره شده چون ثبت شبکه‌های فرعی و واگذاری مجدد را هم لحاظ می‌کند.
ردیف دوم برای مقایسه بر پایهٔ واگذاری‌های رجیستری‌های منطقه‌ای است. ترکیب کورکورانهٔ دو فهرست می‌تواند مقصدهای بیشتری را ناخواسته از تونل خارج کند.

کد کشور ثبت شبکه، محل فیزیکی سرور را تضمین نمی‌کند. تصمیم بر اساس IP مقصد است. دامنهٔ ‎.ir‎ یا نام یک سازمان مثل سنجش به‌تنهایی استثنا نمی‌شود.
فهرست با برنامه توزیع می‌شود و هنگام اتصال به‌صورت آنلاین تغییر نمی‌کند. این گزینه در نصب تازه خاموش است.

## بازبینی و به‌روزرسانی

با Python 3 و Git دستور `python3 scripts/update-iran.py` را اجرا کن. اسکریپت خانواده، عمومی بودن، اندازه، هم‌پوشانی و پوشش کلی بازه‌ها را کنترل می‌کند. پیش از ادغام، تغییر محدوده‌ها را بررسی کن و آزمون‌های مسیریابی را اجرا کن.

SHA-256 of the original JSON files in table order

```
{geo['sha256']}
{registry['sha256']}
```
"""
(root/'app/data/iran.json').write_text(json.dumps(geo, indent=2)+'\n', encoding='utf-8')
(root/'docs/IRAN_IPS.md').write_text(report, encoding='utf-8')
