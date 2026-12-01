---
title: "Reading data"
description: "Reading a station from a script, in three languages."
order: 5
---

A station answers a plain request with its latest readings as JSON. The examples below do the same thing in three languages.

## From the shell

```bash
curl --silent --max-time 10 http://station.local/readings/latest | jq '.temperature'
```

## From Python

```python
import json
import urllib.request

def latest(host: str) -> dict:
    with urllib.request.urlopen(f"http://{host}/readings/latest", timeout=10) as response:
        return json.load(response)

print(latest("station.local")["temperature"])
```

## From TypeScript

```ts
type Reading = { temperature: number; humidity: number; taken: string };

export async function latest(host: string): Promise<Reading> {
  const response = await fetch(`http://${host}/readings/latest`, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`station answered ${response.status}`);
  return (await response.json()) as Reading;
}
```

## What the answer contains

The answer holds one object. Its fields are described in [data formats](./06-data-formats.md), and the units are in [units](./07-units.md).

![A line chart of readings rising and falling across a day](/assets/readings.svg)

Every station in the network is read at a fixed interval, and each reading carries the time it was taken, the sensor that took it, and the value in the unit the sensor reports. A reading that arrives late is kept, marked as late, and never overwritten by a newer one, so a gap in the record always has a reason that can be found later. Volunteers who look after a station are asked to write down anything unusual in the station log, because a log entry written on the day explains a spike far better than a guess made a month afterwards (note 1).
