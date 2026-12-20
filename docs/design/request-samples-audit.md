# OpenAPI request samples audit

The reference corpus is [Mintlify's public API specification at `340993e`](https://github.com/mintlify/docs/blob/340993ec879f7f0e745340adf4d2ff29a121cc6e/openapi.json),
alongside Lateen's `fixtures/api-reference/openapi.json`. The published Mizzen importer rejects all
six upstream operations as missing `operationId`. After assigning unique IDs locally, Mizzen builds
all six operation pages. Two links to pages outside the reduced corpus and one `oneOf` request field
produce warnings; schema composition is not merged by this importer. Bearer security and JSON request
schemas are present in the normalized output.

The public input stays `apiReference.source` and the generated `apiReference.operation` front matter.
Lateen consumes the operation's method, path, first server, parameters, security metadata and
request content. Its operation view holds the three rendered snippets and the manual-completion flag.

| Case | Expected result |
| --- | --- |
| Scalar path, query, header and cookie parameters; JSON or text body | Encoded request target and consistent byte content in all snippets. |
| Authentication or secret-looking source examples/defaults | Values are never copied. Auth credentials are supplied separately by the reader. |
| Unsafe/relative server, server variables, unknown or constrained parameter | Manual note; unavailable server replaced by a reserved example host. |
| Unresolved route parameter or invalid method/path | Manual note without a potentially misleading runnable snippet. |
| Alternate media types, multipart, composition, nondefault parameter style/explode | Manual handling. The importer does not publish serialization metadata; snippets demonstrate the ordinary scalar form, and the public docs call out this limit. |

`test/api-examples.test.ts` freezes the request cases; `test/api-reference/acceptance.test.ts` exercises
the actual Mizzen importer. The packaged-site `api-reference` case checks enhanced and static output.
