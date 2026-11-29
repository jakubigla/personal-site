from checkov.common.models.enums import CheckCategories, CheckResult
from checkov.terraform.checks.resource.base_resource_check import BaseResourceCheck

from _conf import blocks, first


# The page the web build emits (apps/web/src/pages/404.astro -> dist/404.html); a test ties the two.
PAGE_PATH = "/404.html"


class ServesCustom404(BaseResourceCheck):
    def __init__(self):
        super().__init__(
            name="CloudFront serves a custom page with status 404 for missing paths",
            id="CKV_PS_005",
            categories=[CheckCategories.GENERAL_SECURITY],
            supported_resources=["aws_cloudfront_distribution"],
        )

    def scan_resource_conf(self, conf):
        # A private (OAC) bucket answers a missing key with 403, a public one with 404: both must
        # map to the built page, with status 404, or an unknown path leaks the origin's error.
        mapped = set()
        for resp in blocks(conf, "custom_error_response"):
            if (
                first(resp.get("response_code")) in (404, "404")
                and first(resp.get("response_page_path")) == PAGE_PATH
            ):
                mapped.add(str(first(resp.get("error_code"))))
        return CheckResult.PASSED if {"403", "404"} <= mapped else CheckResult.FAILED


check = ServesCustom404()
