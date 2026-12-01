---
title: رابط رکوردها
description: رکوردهای یک دفتر را از راه HTTP بخوانید و بنویسید.
layout: api
permalink: /fa/api/
lang: fa
dir: rtl
examples:
  - title: خواندن یک رکورد
    lang: bash
    code: |
      curl https://example.com/api/entries/tide-gauge
  - title: پاسخ
    lang: json
    code: |
      {
        "id": "tide-gauge",
        "name": "Tide gauge",
        "readings": 62
      }
---

رابط رکوردها رکوردهای دفتر را به‌صورت JSON برمی‌گرداند. هر درخواست فقط‌خواندنی است، مگر خلافش گفته شود.

## خواندن یک رکورد

:::endpoint{method=get path="/api/entries/{id}" parameters='[{"name":"id","type":"string","required":true,"description":"شناسهٔ رکورد."}]'}
یک رکورد را با آخرین شمار خوانش برمی‌گرداند.
:::

شناسهٔ ناموجود، پاسخ `404` با بدنهٔ خالی می‌دهد.

## افزودن یک خوانش

:::endpoint{method=post path="/api/entries/{id}/readings" parameters='[{"name":"id","type":"string","required":true,"description":"شناسهٔ رکورد."}]'}
یک خوانش به رکورد اضافه می‌کند و آن را برمی‌گرداند.
:::

| فیلد | نوع | کاربرد |
| --- | --- | --- |
| `value` | عدد | خوانش، به واحد رکورد. |
| `note` | رشته | یادداشتی کوتاه که با خوانش می‌ماند. |

:::callout{type=caution title="خوانش‌ها ویرایش‌شدنی نیستند"}
به‌جای ویرایش، خوانش تازه بفرستید. خوانش قدیمی در تاریخچه می‌ماند.
:::
