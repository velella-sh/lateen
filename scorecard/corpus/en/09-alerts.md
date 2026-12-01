---
title: "Alerts"
description: "How a silent or faulty station is noticed."
order: 9
---

An alert is a message that a person must act on. The network sends few alerts, so each one gets read.

## The three alerts

1. **Silent**: no reading for sixty minutes.
2. **Stuck**: the same value for six hours in a row on a sensor that normally moves.
3. **Impossible**: a value outside the range of its sensor.

## What to do when one arrives

- Silent: check power and the cable at the post.
- Stuck: look for ice, a spider's web, or a loose connector.
- Impossible: compare with a handheld meter and see [calibration](./04-calibration.md).

## Quiet hours

Alerts are held between 22:00 and 07:00 local time unless the station has been silent for more than six hours.

Every station in the network is read at a fixed interval, and each reading carries the time it was taken, the sensor that took it, and the value in the unit the sensor reports. A reading that arrives late is kept, marked as late, and never overwritten by a newer one, so a gap in the record always has a reason that can be found later. Volunteers who look after a station are asked to write down anything unusual in the station log, because a log entry written on the day explains a spike far better than a guess made a month afterwards (note 1).
