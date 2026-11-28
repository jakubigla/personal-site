import json

from checkov.common.models.enums import CheckCategories, CheckResult
from checkov.terraform.checks.resource.base_resource_check import BaseResourceCheck

from _conf import first

# What a site deploy needs and nothing more: write and prune objects, list the bucket, invalidate.
# Deleting is only allowed alongside a Deny of it on the hashed-asset prefix (ADR-0011).
ALLOWED = {
    "s3:PutObject",
    "s3:DeleteObject",
    "s3:ListBucket",
    "cloudfront:CreateInvalidation",
    "cloudfront:GetInvalidation",
}


def as_list(value):
    return value if isinstance(value, list) else [value]


def too_broad(resource):
    """A resource that is not one named bucket, or objects under one: '*', 'arn:aws:s3:::*/*' ..."""
    if not isinstance(resource, str):
        return True
    base = resource[:-2] if resource.endswith("/*") else resource
    return "*" in base or base in ("", "arn:aws:s3:::")


class DeployRolePermissionsAreNarrow(BaseResourceCheck):
    def __init__(self):
        super().__init__(
            name="The deploy role's inline policy allows only the site bucket write and the distribution invalidation",
            id="CKV_PS_011",
            categories=[CheckCategories.IAM],
            supported_resources=["aws_iam_role_policy"],
        )

    def scan_resource_conf(self, conf):
        raw = first(conf.get("policy"))
        try:
            doc = json.loads(raw) if isinstance(raw, str) else raw
        except ValueError:
            return CheckResult.UNKNOWN
        if not isinstance(doc, dict):
            return CheckResult.UNKNOWN
        statements = doc.get("Statement", [])
        if isinstance(statements, dict):
            statements = [statements]
        deletes, protects = False, False
        for st in statements:
            actions = as_list(st.get("Action"))
            resources = as_list(st.get("Resource"))
            if st.get("Effect") == "Deny":
                if "s3:DeleteObject" in actions and any(isinstance(r, str) and r.endswith("/_astro/*") for r in resources):
                    protects = True
                continue
            if st.get("Effect") != "Allow":
                return CheckResult.FAILED
            if not set(actions) <= ALLOWED:
                return CheckResult.FAILED
            if any(too_broad(r) for r in resources):
                return CheckResult.FAILED
            deletes = deletes or "s3:DeleteObject" in actions
        if deletes and not protects:
            return CheckResult.FAILED
        return CheckResult.PASSED


check = DeployRolePermissionsAreNarrow()
