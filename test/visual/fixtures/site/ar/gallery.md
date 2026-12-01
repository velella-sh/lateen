---
title: معرض المكوّنات
description: كل مكوّن في حالته الافتراضية وأشكاله، بمحتوى ثابت.
layout: doc
permalink: /ar/gallery/
lang: ar
dir: rtl
stats:
  - value: "12"
    label: صفحات
  - value: "3"
    label: ميزة
  - value: "1,204"
    label: العدد
guide:
  from: "0.2"
  to: "0.3"
  time: 20 min
  risk: done
---

كل مكوّنات القالب في حالتها الافتراضية وأشكالها. المحتوى والتواريخ ثابتة.

## a11y-report

::a11y-report{from=report-example/accessibility}

## abbr

واجهة :abbr[API]{title="واجهة برمجة التطبيقات"} مستقرة.

## backdrop

::backdrop

## badge

::badge{label="New" variant=tip}
::badge{label="Beta" variant=important}
::badge{label="Old" variant=caution}

## bar-chart

::bar-chart{from=bar-chart category=quarter value=users title="Users by quarter"}

## before-after

:::before-after
```ts
const dir = "build";
```

```ts
const dir = "dist";
```
:::

## bleed

:::bleed{side=both}
كتلة عريضة تخرج من عمود النص.
:::

## budget-report

::budget-report{from=report-example/performance targets="js=8000,css=7000"}

## scorecard-report

::scorecard-report{from=scorecard-example}

## family-sites

::family-sites{from=family-review}

## button

:button[ابدأ]{href="/gallery/" variant=primary} :button[اقرأ المزيد]{href="/gallery/" variant=secondary}

## callout

:::callout{type=note title="ملاحظة"}
ملاحظة بشريط تمييز.
:::

:::callout{type=tip title="ملاحظة"}
نصيحة مفيدة.
:::

:::callout{type=important title="ملاحظة"}
ملاحظة مهمة.
:::

:::callout{type=warning title="حذر"}
تحذير.
:::

:::callout{type=caution title="حذر"}
تنبيه حذر.
:::

## cards

Layout component: the home layout draws it from `sections` in front matter, so see the home page of this fixture.

## changelog-entry

:::changelog-entry{version="1.2.0" date="2026-11-09" categories="added,fixed"}
- ثبّت الحزمة.
- شغّل البناء.
:::

## charts

::charts{title="Pages by section"}

## check-list

:::check-list
- `npm run build` — شغّل البناء.
- `npm test` — اقرأ المخرجات.
:::

## citation

::citation{title="Example citation" url="https://example.com/guide/" source="handbook" date="2026-01-12"}

## cli-demo

:::cli-demo{play}
```sh
$ example install example-package
Installed 1 package
$ example run missing-task
! error: no task named missing-task
```
:::

## code

```ts {2} title="answer.ts" showLineNumbers
const question = "life";
export const answer = 42;
```

Inline `code` in a sentence.

## code-tabs

:::code-tabs{labels='["npm","pnpm"]'}
```bash
npm install mizzen
```

```bash
pnpm add mizzen
```
:::

## cta-band

::cta-band{title="معرض المكوّنات" lead="كل مكوّن في حالته الافتراضية وأشكاله، بمحتوى ثابت." label="الرئيسية" url="/ar/"}

## data-explorer

::data-explorer{from=books columns=title,pages sort=title}

## dated-list

::dated-list{items='[{"date":"2026-03-04","label":"Alpha release"},{"date":"2026-02-11","label":"Beta release"},{"date":"2026-01-09","label":"First preview"}]'}

## details

:::details{summary="عرض التفاصيل"}
المحتوى المخفي.
:::

:::details{summary="مفتوح افتراضيًا" open}
المحتوى المخفي.
:::

## diff-block

:::diff-block
```diff
 publish:
-  dir: build
+  dir: dist
 keep:
```
:::

## drift-banner

::drift-banner

## embed

::embed{src="https://example.com/embed" title="Example embed"}

## embed-code

::embed-code{src="/refinement/" title="Example"}

## endpoint

:::endpoint{method=get path="/users/{id}" parameters='[{"name":"id","type":"uuid","required":true,"description":"The user id."}]'}
المحتوى المخفي.
:::

:::endpoint{method=post path="/users"}
المحتوى المخفي.
:::

## feature-grid

Layout component: a layout passes it the `features` list, which Markdown cannot supply yet.

## figure

::figure{src="/assets/gallery.svg" alt="دائرة زرقاء ومستطيل" caption="تعليق على الصورة." zoom="true"}

## file-tree

:::file-tree{label="Project layout"}
- content/ # pages
  - **index.md** # home
- mizzen.yml
:::

## frame

:::frame{title="معرض المكوّنات" caption="تعليق على الصورة."}
المحتوى المخفي.
:::

## gallery-filters

Facet filters, sort links and a count for a gallery, as plain links that work without JavaScript.

## gallery-card

مكوّن تخطيط: يبنيه تخطيط المعرض من السجلات، فراجع صفحة معرض مبنية من البيانات.

## guide-prerequisites

<section class="guide-prerequisites" aria-labelledby="guide-prerequisites-title"><h2 class="guide-prerequisites-title" id="guide-prerequisites-title">المتطلبات</h2><ul class="guide-prerequisites-list"><li class="guide-prerequisites-item"><a href="/install/">ثبّت Node 24</a></li><li class="guide-prerequisites-item">مدير حزم <span class="guide-prerequisites-optional">اختياري</span></li></ul></section>

## guide-summary

::guide-summary

## heading-anchor

### معرض المكوّنات

#### كل مكوّن في حالته الافتراضية وأشكاله، بمحتوى ثابت.

## hero

::hero{eyebrow="ميزة" title="معرض المكوّنات" lead="كل مكوّن في حالته الافتراضية وأشكاله، بمحتوى ثابت." align=start}

::hero{eyebrow="ميزة" title="معرض المكوّنات" lead="كل مكوّن في حالته الافتراضية وأشكاله، بمحتوى ثابت." align=center}

## install-tabs

::install-tabs{package="@velella/lateen"}

## icon

افتح :icon{name=arrow-right label="التالي"} و:icon{name=search}.

## kbd

Press :kbd[Ctrl]+:kbd[K] to search.

## key-value

:::key-value
الإصدار: 1.0
الترخيص: MIT
:::

## line-chart

::line-chart{from=line-chart category=month value="north,south" title="Users by month"}

## link-card

::link-card{href="/ar/" title="الرئيسية" description="بطاقة ترتفع عند المرور."}

## mermaid

```mermaid
flowchart LR
  A[Source] --> B[Build] --> C[Site]
```

## motif

::motif{seed="gallery" pattern="contours"}

## os-tabs

:::os-tabs{id="gallery-os"}
### macOS

```bash
brew install mizzen
```

### ويندوز

```powershell
winget install mizzen
```

### لينكس

```bash
curl -fsSL https://get.mizzen.dev | sh
```
:::

## output-block

:::output-block{label="Build" stream=stdout exit=0 duration=340}
Written 12 pages to dist
:::

## page-status

::page-status{status=deprecated since="0.2" replaced_by="/ar/gallery/"}

## page-tool

A page with `tool: tool.js` loads that browser tool in a named slot and keeps a plain link without JavaScript.

## version-notice

A page outside the default version states its version and links to the equivalent page in the default version.

## performance-chart

::performance-chart

## preset-preview

::preset-preview{preset=graphite}

## quote

:::quote{name="مراجع" source="https://example.com/guide/"}
يلتف النص داخل العمود بدلًا من أن يُقطع على شاشة ضيقة.
:::

::quote{text="اقتباس بلا إسناد يبقى كتلة اقتباس عادية."}

## progress

::progress{value=6 max=10 label="الصفحات المنقولة"}

::progress{label="جاهزية الإصدار" max=10 segments='[{"label":"تم","value":4,"status":"done"},{"label":"قيد المراجعة","value":2,"status":"review"},{"label":"متأخر","value":1,"status":"late"},{"label":"قيد الانتظار","value":2,"status":"pending"}]'}

## reading-time

::reading-time{minutes=3 words=600 showWords}

## record-table

::record-table{from=books caption="الكتب" columns='[{"field": "title", "label": "العنوان"}, {"field": "pages", "label": "الصفحات", "kind": "number"}, {"field": "published", "label": "النشر", "kind": "date"}]'}

## schema-table

::schema-table{data="schema-table" label="Widget options"}

## stat-strip

::stat-strip

## state

::state{kind=empty description="لا توجد مقالات بعد."}

## status

:status[Done]{tone=positive} :status[Late]{tone=negative} :status[Soon]{tone=caution}

## status-banner

::status-banner{status=deprecated replacement="/ar/gallery/" version="0.2.0"}

## status-legend

::status-legend

## steps

:::steps
1. ثبّت الحزمة.
2. شغّل البناء.
3. اقرأ المخرجات.
:::

## symbol

استخدم :symbol[runExample]{signature="runExample(): void" href="/ar/gallery/"} لتشغيل المثال.

## symbol-popover

::symbol-popover{name="runExample" signature="runExample(input: Input): Promise<Result>" href="/ar/gallery/"}

## table

| الاسم | العدد |
| --- | ---: |
| ألف | 12 |
| باء | 1,204 |

## tabs

:::tabs{group="gallery-tabs"}
### واحد

التبويب الأول.

### اثنان

التبويب الثاني.
:::

## term

مصطلح داخل النص :term[Build]{id=build} و :term[مصطلح مجهول] بلا مدخل.

## tags

::tags{items='["دليل",{"label":"مرجع","url":"/ar/gallery/"}]'}

## terminal

:::terminal
$ npm install mizzen
added 1 package

$ npm run build
Built 12 pages.
:::

## tested-chip

::tested-chip{passed=2 failed=0 lastPassed=2026-11-09}

::tested-chip{passed=0 failed=1 lastPassed=2026-11-09}

## timeline

::timeline{from=timeline caption="الخط الزمني للمشروع"}

## tool-island

:::tool-island{title="Count words" fallback="Run wc -w on the file" href="https://example.com/wc"}
Paste text or choose a file and the words are counted in this browser.
:::

## trap

:::trap
تنبيه حذر.
:::

## trust-panel

:::trust-panel{level=verified reasons="3 of 3 examples passed|No drift findings" lastReviewer="Ada Lovelace"}
:::

:::trust-panel{level=review-due reasons="Reviewed more than 90 days ago."}
:::

## variables-form

::variables-form{id="gallery" group="gallery"}

## version-badge

::version-badge{version=0.3}

::version-badge{version=0.3 variant=changed}

## version-diff

:::version-diff{from="v1" to="v2" changes='[{"kind":"added","title":"Retries"},{"kind":"removed","title":"Legacy flags"},{"kind":"changed","title":"Install"}]'}
:::

## video

::video{src="https://www.youtube.com/watch?v=aqz-KE-bpKQ" title="Example video"}

## wcag-checklist

::wcag-checklist{from=wcag}

## search-result

<ul class="search-result">
<li class="search-result"><span class="search-result-project"><bdi>Handbook</bdi></span><a class="search-result-link" href="/handbook/guide/"><span class="search-result-path"><bdi>/handbook/</bdi></span><span class="search-result-title">Install the theme</span><span class="search-result-excerpt">Add Lateen to a Mizzen site.</span></a></li>
<li class="search-result"><a class="search-result-link" href="/guide/install/"><span class="search-result-path"><bdi>/guide/</bdi></span><span class="search-result-title">Install</span><span class="search-result-excerpt">The first page of this site.</span></a></li>
</ul>


## chart-data

جدول البيانات المغلقة أسفل كل رسم؛ مكوّنات الرسم تنشئه.

## compare

::compare{from=books ids="a,b" fields='[{"field": "pages", "label": "Pages", "kind": "number"}, {"field": "published", "label": "Published", "kind": "date"}]'}

## glossary

::glossary

## related-guides

الأدلة السابقة والتالية والمرتبطة أسفل صفحة الدليل.

## stacked-bar

::stacked-bar{from=stacked-bar category=category series=series value=value title="الإيراد حسب المنطقة"}

## brand-studio

::brand-studio
