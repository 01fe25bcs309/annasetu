from selenium.webdriver.common.by import By


def test_homepage_loads_with_impact_stats(app):
    assert "Annasetu" in app.title
    assert "AnnaSetu" in app.find_element(By.CSS_SELECTOR, ".logo").text

    hero_heading = app.find_element(By.CSS_SELECTOR, "#v-home h1").text
    assert "Share surplus food" in hero_heading

    # All 7 main navigation links should be present
    nav_sections = [
        el.get_attribute("data-v")
        for el in app.find_elements(By.CSS_SELECTOR, "header nav a")
    ]
    assert nav_sections == ["home", "food", "donate", "ngo", "track", "about", "help"]

    # Seeded demo data has 2 completed deliveries (60 + 120 = 180 meals)
    meals_text = app.find_element(By.ID, "s-meals").text.replace(",", "")
    assert int(meals_text) >= 180

    # Four stat cards should render from the backend /api/state response
    stat_cards = app.find_elements(By.CSS_SELECTOR, "#stats .stat")
    assert len(stat_cards) == 4
    labels = [card.find_element(By.TAG_NAME, "span").text for card in stat_cards]
    assert labels == [
        "donations completed",
        "registered donors",
        "registered NGOs",
        "listings open now",
    ]

    # Ensure no severe JavaScript errors occurred during load
    # (Ignore missing favicon.ico and external Google Fonts network errors if offline)
    severe_logs = [
        entry["message"]
        for entry in app.get_log("browser")
        if entry["level"] == "SEVERE"
        and "fonts.googleapis.com" not in entry["message"]
        and "favicon.ico" not in entry["message"]
    ]
    assert severe_logs == [], f"Unexpected browser errors: {severe_logs}"
