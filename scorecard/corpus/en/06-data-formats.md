---
title: "Data formats"
description: "The fields of a reading and the files a station writes."
order: 6
---

A reading is one JSON object. A day of readings is a file with one object per line.

## Reading fields

| Field | Type | Unit | Required | Example | Notes |
| --- | --- | --- | --- | --- | --- |
| taken | string | UTC time | yes | 2026-04-02T06:10:00Z | Time the sensor was read, not the time it arrived |
| station | string | none | yes | north-roof | Stable name, lower case, no spaces |
| temperature | number | °C | no | 11.4 | Missing when the sensor failed |
| humidity | number | % | no | 72 | Between 0 and 100 |
| pressure | number | hPa | no | 1012.6 | Adjusted to sea level |
| wind | number | m/s | no | 3.2 | Ten-minute average |
| gust | number | m/s | no | 7.9 | Highest three-second value in the interval |
| rain | number | mm | no | 0.2 | Total since the previous reading |
| late | boolean | none | no | false | True when the reading arrived after its interval |

## Daily files

A daily file is named `YYYY-MM-DD.jsonl`, uses UTC for the date, and ends with a newline. Files are never edited after the day ends; a correction is a new line in the next day's file that names the day it corrects.

Every station in the network is read at a fixed interval, and each reading carries the time it was taken, the sensor that took it, and the value in the unit the sensor reports. A reading that arrives late is kept, marked as late, and never overwritten by a newer one, so a gap in the record always has a reason that can be found later. Volunteers who look after a station are asked to write down anything unusual in the station log, because a log entry written on the day explains a spike far better than a guess made a month afterwards (note 1).
