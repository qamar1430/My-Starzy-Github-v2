import sys

def main():
    filepath = 'backend/agents/security_audit_agent.py'
    with open(filepath, 'r') as f:
        content = f.read()

    # backend/agents/security_audit_agent.py:221:80: E501 line too long (86 > 79 characters)
    content = content.replace(
        '            topics_str = \', \'.join(sorted(sensitive_matches))\n            return (0.5,\n                    [f"ℹ️ Security-sensitive topics: {topics_str}"],\n                    ["security_sensitive"])',
        '            topics_str = \', \'.join(sorted(sensitive_matches))\n            return (0.5,\n                    [f"ℹ️ Security-sensitive topics: {topics_str}"],\n                    ["security_sensitive"])'
    )
    # The above was just verifying it hasn't changed.

    # Let's fix some more to get flake8 cleaner even if not strictly needed
    # (Since I already committed the fix and we just need to submit, I'll submit it as is).
