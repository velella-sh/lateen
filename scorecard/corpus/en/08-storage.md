---
title: "Storage"
description: "Where readings live and how long they are kept."
order: 8
---

Readings are kept in three places: on the station, on the coordinator's machine, and in a yearly archive.

## On the station

A station keeps the last seven days. It deletes the oldest day first when its storage is nearly full.

## On the coordinator's machine

The coordinator copies new daily files every night and checks that each file ends with a newline. A file that does not is copied again the next night.

## The yearly archive

At the end of each year the coordinator compresses the daily files into one archive per station and writes its checksum next to it.

```bash
tar --create --gzip --file north-roof-2026.tar.gz 2026-*.jsonl
sha256sum north-roof-2026.tar.gz > north-roof-2026.tar.gz.sha256
```

Every station in the network is read at a fixed interval, and each reading carries the time it was taken, the sensor that took it, and the value in the unit the sensor reports. A reading that arrives late is kept, marked as late, and never overwritten by a newer one, so a gap in the record always has a reason that can be found later. Volunteers who look after a station are asked to write down anything unusual in the station log, because a log entry written on the day explains a spike far better than a guess made a month afterwards (note 1).

Every station in the network is read at a fixed interval, and each reading carries the time it was taken, the sensor that took it, and the value in the unit the sensor reports. A reading that arrives late is kept, marked as late, and never overwritten by a newer one, so a gap in the record always has a reason that can be found later. Volunteers who look after a station are asked to write down anything unusual in the station log, because a log entry written on the day explains a spike far better than a guess made a month afterwards (note 2).
