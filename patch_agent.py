import re

with open("backend/agents/trend_analyst_agent.py", "r") as f:
    content = f.read()

old_method = r"""    def _compute_trends\(self, repos: list\[dict\]\) -> dict:
        \"\"\"Compute statistical trends from repo data\.\"\"\"
        languages = Counter\(r\.get\("language", "Unknown"\) for r in repos if r\.get\("language"\)\)
        topics = Counter\(t for r in repos for t in r\.get\("topics", \[\]\)\)

        # Star ranges
        star_ranges = \{"0-100": 0, "100-1K": 0, "1K-10K": 0, "10K-100K": 0, "100K\+": 0\}
        for r in repos:
            s = r\.get\("stars", 0\)
            if s < 100:
                star_ranges\["0-100"\] \+= 1
            elif s < 1000:
                star_ranges\["100-1K"\] \+= 1
            elif s < 10000:
                star_ranges\["1K-10K"\] \+= 1
            elif s < 100000:
                star_ranges\["10K-100K"\] \+= 1
            else:
                star_ranges\["100K\+"\] \+= 1

        # Creation year distribution
        years: dict\[str, int\] = defaultdict\(int\)
        for r in repos:
            created = r\.get\("created_at", ""\)
            if created:
                year = created\[:4\]
                years\[year\] \+= 1

        # Recently updated \(last 6 months\)
        from datetime import datetime, timezone
        now = datetime\.now\(timezone\.utc\)
        recent = \[\]
        for r in repos:
            updated = r\.get\("updated_at", ""\)
            if updated:
                try:
                    dt = datetime\.fromisoformat\(updated\.replace\("Z", "\+00:00"\)\)
                    days_ago = \(now - dt\)\.days
                    if days_ago < 180:
                        recent\.append\(r\["full_name"\]\)
                except Exception:
                    pass

        return \{
            "languages": dict\(languages\.most_common\(15\)\),
            "topics": dict\(topics\.most_common\(20\)\),
            "star_ranges": star_ranges,
            "creation_years": dict\(sorted\(years\.items\(\)\)\),
            "recently_updated_count": len\(recent\),
            "recently_updated": recent\[:20\],
            "archived_count": sum\(1 for r in repos if r\.get\("is_archived"\)\),
            "total": len\(repos\),
        \}"""

new_method = """    def _compute_trends(self, repos: list[dict]) -> dict:
        \"\"\"Compute statistical trends from repo data.\"\"\"
        # Using simple dictionaries is often faster than Counter for simple increments
        languages = {}
        topics = {}

        sr_0_100 = 0
        sr_100_1k = 0
        sr_1k_10k = 0
        sr_10k_100k = 0
        sr_100k_plus = 0

        years: dict[str, int] = {}
        recent = []
        archived_count = 0

        from datetime import datetime, timezone, timedelta
        now = datetime.now(timezone.utc)
        six_months_ago_str = (now - timedelta(days=180)).isoformat().replace('+00:00', 'Z')

        # Local variable lookups are faster than instance/global lookups
        recent_append = recent.append

        for r in repos:
            # We use dict.get for safety but direct access where possible

            # 1. Languages
            lang = r.get("language")
            if lang:
                languages[lang] = languages.get(lang, 0) + 1

            # 2. Topics
            t_list = r.get("topics")
            if t_list:
                for t in t_list:
                    topics[t] = topics.get(t, 0) + 1

            # 3. Stars
            s = r.get("stars", 0)
            if s < 100:
                sr_0_100 += 1
            elif s < 1000:
                sr_100_1k += 1
            elif s < 10000:
                sr_1k_10k += 1
            elif s < 100000:
                sr_10k_100k += 1
            else:
                sr_100k_plus += 1

            # 4. Creation year
            created = r.get("created_at")
            if created:
                year = created[:4]
                years[year] = years.get(year, 0) + 1

            # 5. Recently updated
            updated = r.get("updated_at")
            if updated and updated >= six_months_ago_str:
                recent_append(r.get("full_name", ""))

            # 6. Archived
            if r.get("is_archived"):
                archived_count += 1

        # Convert back to Counter to easily use most_common
        return {
            "languages": dict(Counter(languages).most_common(15)),
            "topics": dict(Counter(topics).most_common(20)),
            "star_ranges": {
                "0-100": sr_0_100,
                "100-1K": sr_100_1k,
                "1K-10K": sr_1k_10k,
                "10K-100K": sr_10k_100k,
                "100K+": sr_100k_plus
            },
            "creation_years": dict(sorted(years.items())),
            "recently_updated_count": len(recent),
            "recently_updated": recent[:20],
            "archived_count": archived_count,
            "total": len(repos),
        }"""

if not re.search(old_method, content, flags=re.DOTALL):
    print("Could not find the old method to replace!")
else:
    new_content = re.sub(old_method, new_method, content, flags=re.DOTALL)
    with open("backend/agents/trend_analyst_agent.py", "w") as f:
        f.write(new_content)
    print("Replaced method successfully.")
