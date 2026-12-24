from selenium.webdriver.common.by import By

from conftest import nav_to


def test_available_food_listings_display(app):
    nav_to(app, "food")

    cards = app.find_elements(By.CSS_SELECTOR, "#list article.card")
    assert len(cards) >= 2

    titles = [card.find_element(By.TAG_NAME, "h3").text for card in cards]
    assert "Chapati and dal" in titles
    assert "Veg biryani and raita" in titles

    # Delivered seeded listings should not appear under Available food
    assert "Idli and chutney" not in titles
    assert "Rice and sambar" not in titles

    # Check details on the first seeded listing card
    chapati_card = next(
        c for c in cards if c.find_element(By.TAG_NAME, "h3").text == "Chapati and dal"
    )
    text = chapati_card.text
    assert "40 meals" in text
    assert "Annapurna Mess" in text
    assert "Vidyanagar, Hubballi" in text
    assert "Use before" in text
    assert chapati_card.find_element(By.CSS_SELECTOR, "button[data-req]").is_displayed()
