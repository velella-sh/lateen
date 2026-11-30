---
title: رابط برنامه‌نویسی
description: چیدمان API به زبان فارسی با پنل نمونه‌ها.
layout: api
permalink: /fa/api/
lang: fa
dir: rtl
examples:
  - title: خواندن یک صفحه
    lang: bash
    code: |
      curl https://example.com/api/pages/install
  - title: جست‌وجو
    lang: bash
    code: |
      curl "https://example.com/api/search?q=theme"
---

چیدمان API متن را در صفحه‌های عریض کنار پنلی از نمونه‌ها قرار می‌دهد.

## پارامترها

| نام | نوع | اجباری | کاربرد |
| --- | --- | --- | --- |
| `page` | string | بله | مسیر نشانی صفحه. |
| `q` | string | خیر | عبارت جست‌وجو. |

## پاسخ

```json
{ "title": "Install", "url": "/install/" }
```
