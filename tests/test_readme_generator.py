import pytest
from unittest.mock import Mock

from backend.agents.readme_generator_agent import ReadmeGeneratorAgent

@pytest.fixture
def sample_repos():
    return [
        {"id": 1, "full_name": "user/repo1", "stars": 100, "language": "Python", "description": "Desc 1"},
        {"id": 2, "full_name": "user/repo2", "stars": 50, "language": "JavaScript", "description": "Desc 2"},
        {"id": 3, "full_name": "user/repo3", "stars": 200, "language": "Python", "description": "Desc 3"},
    ]

@pytest.fixture
def sample_summaries():
    return {
        "summarize_1": {"summary": "AI summary 1"},
        "summarize_2": {"summary": "AI summary 2"},
    }

@pytest.fixture
def sample_categories():
    return {
        "Web": {"repos": ["user/repo2"], "description": "Web dev"},
        "Data Science": {"repos": ["user/repo1", "user/repo3"], "description": "Data tools"},
    }

@pytest.fixture
def sample_recommendations():
    return {
        "user_profile": {"developer_type": "Full Stack", "skill_level": "advanced", "focus_areas": ["Web", "Data"]},
        "recommendations": [{"full_name": "user/rec1", "reason": "Good for you"}],
        "collection_insights": {"overall_assessment": "Great!", "diversity_score": 8, "recency_score": 7, "quality_score": 9}
    }

def test_generate_readme_output_unchanged(sample_repos, sample_summaries, sample_categories, sample_recommendations):
    ai_mgr = Mock()
    pm_mgr = Mock()
    agent = ReadmeGeneratorAgent(ai_manager=ai_mgr, progress_manager=pm_mgr)

    output = agent._generate_readme(
        sample_repos,
        sample_summaries,
        sample_categories,
        sample_recommendations,
        "testuser"
    )

    assert "testuser's Curated GitHub Stars" in output
    assert "Total Starred | **3**" in output
    assert "Total Stars Given | **350**" in output
    assert "Python, JavaScript" in output or "JavaScript, Python" in output
    assert "user/repo3" in output
    assert "user/repo1" in output
    assert "AI summary 1" in output
    assert "user/rec1" in output
    assert "Good for you" in output
    assert "Great!" in output

def test_generate_readme_empty(sample_repos, sample_summaries, sample_categories, sample_recommendations):
    ai_mgr = Mock()
    pm_mgr = Mock()
    agent = ReadmeGeneratorAgent(ai_manager=ai_mgr, progress_manager=pm_mgr)

    output = agent._generate_readme(
        [],
        {},
        {},
        {},
        "testuser"
    )
    assert "testuser's Curated GitHub Stars" in output
    assert "Total Starred | **0**" in output
