---
title: "Networking"
description: "Connecting a station to the coordinator."
order: 10
---

A station connects over a wired link when it can and over a wireless link when it must.

## Wired

Plug the station into the router and give it a fixed address. Write the address on the inside of the box lid.

## Wireless

Use a dedicated network for the station. A station on a shared network is a station that disappears when someone changes the password.

## Checking the link

```bash
ping -c 5 station.local
curl --silent --head http://station.local/readings/latest | head -n 1
```

A healthy link answers every ping and returns a status line in under a second.

Every station in the network is read at a fixed interval, and each reading carries the time it was taken, the sensor that took it, and the value in the unit the sensor reports. A reading that arrives late is kept, marked as late, and never overwritten by a newer one, so a gap in the record always has a reason that can be found later. Volunteers who look after a station are asked to write down anything unusual in the station log, because a log entry written on the day explains a spike far better than a guess made a month afterwards (note 1).
