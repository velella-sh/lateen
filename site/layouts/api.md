---
title: API layout
description: A hand-written API page with the examples panel beside the text on wide screens.
layout: api
permalink: /layouts/api/
examples:
  - title: Fetch a user
    lang: bash
    code: |
      curl https://api.example.com/users/u_123 \
        -H "Authorization: Bearer $TOKEN"
  - title: Response
    lang: json
    code: |
      { "id": "u_123", "name": "Ada" }
  - title: Create a user
    lang: bash
    code: |
      curl -X POST https://api.example.com/users \
        -H "Content-Type: application/json" \
        -d '{"name":"Ada"}'
---

Use `layout: api` for a page you write by hand: the text on the left, a panel of examples on the
right. At 1280 pixels and wider the panel stays in view below the header while you scroll; below
that it follows the text under its own heading.

## Get a user

:::endpoint{method=get path="/users/{id}" parameters='[{"name":"id","type":"uuid","required":true,"description":"The user id."}]'}
Returns the user with this id. The response body is the user as JSON.
:::

## Create a user

:::endpoint{method=post path="/users"}
Creates a user from the JSON body. The new user is returned with its id.
:::

## Update a user

:::endpoint{method=patch path="/users/{id}" parameters='[{"name":"id","type":"uuid","required":true,"description":"The user id."}]'}
Changes the fields you send and leaves the rest as they are.
:::

## Delete a user

:::endpoint{method=delete path="/users/{id}" parameters='[{"name":"id","type":"uuid","required":true,"description":"The user id."}]'}
Removes the user. The call returns no body.
:::

## Front matter

The panel reads `examples` from front matter: a list of `title`, `lang` and `code`. A page with no
usable example renders without a panel.
