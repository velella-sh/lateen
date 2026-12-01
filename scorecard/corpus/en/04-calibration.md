---
title: "Calibration"
description: "How to check a sensor against a reference and record the offset."
order: 4
---

Calibration means comparing a sensor with a reference and writing down the difference. It does not change the sensor; it changes how the reading is interpreted.

## The offset table

| Sensor | Reference | Offset | Checked on | Checked by |
| --- | --- | --- | --- | --- |
| Temperature A | Glass thermometer | -0.4 °C | 2026-03-02 | Volunteer 1 |
| Temperature B | Glass thermometer | 0.1 °C | 2026-03-02 | Volunteer 1 |
| Humidity A | Salt reference | 1.8 % | 2026-03-09 | Volunteer 2 |
| Pressure A | Neighbouring airport | -0.6 hPa | 2026-03-16 | Volunteer 3 |

## Method

1. Let the sensor settle for thirty minutes beside the reference.
2. Take five readings, one minute apart.
3. Subtract the reference from the average of the five.
4. Record the offset in the station log with the date.

## How often

Check temperature and humidity every six months. Check pressure once a year. Check the rain gauge whenever a heavy storm has passed, by pouring in a measured amount of water.

Every station in the network is read at a fixed interval, and each reading carries the time it was taken, the sensor that took it, and the value in the unit the sensor reports. A reading that arrives late is kept, marked as late, and never overwritten by a newer one, so a gap in the record always has a reason that can be found later. Volunteers who look after a station are asked to write down anything unusual in the station log, because a log entry written on the day explains a spike far better than a guess made a month afterwards (note 1).
