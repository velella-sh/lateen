---
title: "Units"
description: "The units used everywhere in the network and why."
order: 7
---

The network uses metric units with one exception that is noted below. Using one set of units everywhere is what makes two stations comparable.

## The units

- Temperature in degrees Celsius.
- Pressure in hectopascals, adjusted to sea level.
- Wind in metres per second.
- Rain in millimetres.

## The one exception

Wind direction is given in degrees clockwise from north, from 0 to 359. A reading of 360 is written as 0.

## Converting for display

| From | To | Multiply by |
| --- | --- | --- |
| m/s | km/h | 3.6 |
| m/s | knots | 1.944 |
| mm | inches | 0.0394 |
| hPa | inHg | 0.02953 |

Every station in the network is read at a fixed interval, and each reading carries the time it was taken, the sensor that took it, and the value in the unit the sensor reports. A reading that arrives late is kept, marked as late, and never overwritten by a newer one, so a gap in the record always has a reason that can be found later. Volunteers who look after a station are asked to write down anything unusual in the station log, because a log entry written on the day explains a spike far better than a guess made a month afterwards (note 1).

Every station in the network is read at a fixed interval, and each reading carries the time it was taken, the sensor that took it, and the value in the unit the sensor reports. A reading that arrives late is kept, marked as late, and never overwritten by a newer one, so a gap in the record always has a reason that can be found later. Volunteers who look after a station are asked to write down anything unusual in the station log, because a log entry written on the day explains a spike far better than a guess made a month afterwards (note 2).
