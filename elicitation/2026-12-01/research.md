# Elicitation research

## Queries

- `CloudFront S3 origin access control 403 AccessDenied missing object key` - sent
- `CloudFront Function 301 redirect legacy URL static site` - sent
- `CloudFront redirect http to https and www to apex single redirect` - sent
- `S3 cache-control immutable hashed assets html short max-age CloudFront` - sent
- `CloudFront custom error response 403 to 404 page S3 OAC ListBucket` - sent
- `CloudFront viewer protocol policy redirect-to-https runs before viewer request function` - sent
- `Terraform aws_cloudfront_function publish true LIVE stage DEVELOPMENT not served` - sent
- `aws s3 sync cache-control metadata not updated for unchanged files` - sent
- `CloudFront custom error response does not apply to CloudFront Function generated response` - sent
- `CloudFront Function redirect http www to https apex one hop viewer protocol policy allow-all` - sent

## Findings

- A private object-store origin answers 403 AccessDenied, not 404, for a missing key when the CDN principal lacks list permission; a 403 on a legacy file URL usually means the request reached the origin and the key is absent, i.e. no edge redirect ran ([Troubleshoot 403 errors from a REST API origin behind the CDN](https://www.repost.aws/knowledge-center/s3-rest-api-cloudfront-error-403))
- Granting list permission to the CDN origin principal only (never publicly) turns misses into a true 404; a custom error response is still needed to serve the 404 page ([HTTP 403 status code (Permission Denied)](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/http-403-permission-denied.html))
- When a custom error page is configured but cannot be fetched, the CDN returns the origin's original status code to the viewer, so a raw 403 at the edge can also mean the error-page mapping did not apply ([Configure error response behavior](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/custom-error-pages-procedure.html))
- The usual pattern for legacy file URLs on a static site is a viewer-request edge function holding a small old-path to new-path map that returns 301 with a Location header before the cache or origin is consulted; large maps risk the function's tight execution limit ([How to use CloudFront Functions for URL rewrites](https://oneuptime.com/blog/post/2026-02-12-cloudfront-functions-url-rewrites/view))
- Edge functions are created in a DEVELOPMENT stage; only the LIVE copy runs on a cache behaviour, and publishing copies DEVELOPMENT to LIVE, so code merged to the repo has no effect until the infrastructure change is applied and published ([Publish functions](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/publish-function.html))
- The CDN's "redirect HTTP to HTTPS" viewer protocol policy issues its own 301 that keeps the host, so an http request to the www host takes two hops (scheme, then host) unless the policy allows HTTP and a single edge function rewrites both scheme and host ([Require HTTPS between viewers and the CDN](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-https-viewers-to-cloudfront.html))
- A community edge-function example redirects both http and https www requests to the https apex in one 301; this is not official guidance and needs a test that HTTPS is still enforced for every other request ([www to apex edge function example](https://gist.github.com/karpolan/ecce9c372bebb448ee04cc240ca5c8aa))
- Recommended caching for a static site: content-hashed assets "public, max-age=31536000, immutable"; HTML without version identifiers gets a short max-age (60 to 300 s), optionally with stale-while-revalidate ([Host SPAs with tiered TTLs on the CDN and object store](https://aws.amazon.com/blogs/networking-and-content-delivery/host-single-page-applications-spa-with-tiered-ttls-on-cloudfront-and-s3))
- The CDN caps origin max-age at the cache policy's Maximum TTL, so the header the viewer sees and the edge TTL must both be checked; a managed "caching optimized" policy honours origin max-age ([Controlling how long object store content is cached by the CDN](https://docs.aws.amazon.com/whitepapers/latest/build-static-websites-aws/controlling-how-long-amazon-s3-content-is-cached-by-amazon-cloudfront.html))
- A CLI sync only applies --cache-control to the objects it actually transfers; unchanged objects keep their old metadata, so assets uploaded before a cache-header change keep the old header until re-copied with a metadata replace ([s3 sync command reference](https://docs.aws.amazon.com/cli/latest/reference/s3/sync.html))

## NFR checklist

| Area | Result | Ref |
|---|---|---|
| security | covered | NFR-012 |
| privacy-and-compliance | likely-n/a | redirects and cache headers carry no personal data |
| performance | covered | NFR-001 |
| availability-and-recovery | covered | NFR-030 |
| scalability | likely-n/a | static files at the edge; the request does not change load |
| data-retention-and-backup | likely-n/a | no stored data; the site rebuilds from the repo |
| observability | gap | no post-deploy smoke check of legacy redirects, redirect hop count and cache headers on the live edge |
| accessibility | likely-n/a | the request touches HTTP redirects and headers, not page content |
| internationalisation | likely-n/a | the request has no language or locale aspect |
| maintainability | covered | NFR-020 |
| portability-and-deployment | gap | edge function and distribution changes merged after the first attended apply have no stated path to the live edge, so live can drift from main |
| cost | covered | NFR-019 |
