from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import Select

from conftest import nav_to


def _card_titles(driver):
    return [
        card.find_element(By.TAG_NAME, "h3").text
        for card in driver.find_elements(By.CSS_SELECTOR, "#list article.card")
    ]


def test_filter_by_donor_type_and_search_text(app):
    nav_to(app, "food")

    donor_filter = Select(app.find_element(By.ID, "f-type"))
    search_box = app.find_element(By.ID, "f-q")

    # Filter by Restaurant -> Spice Garden listing
    donor_filter.select_by_visible_text("Restaurant")
    titles = _card_titles(app)
    assert "Veg biryani and raita" in titles
    assert "Chapati and dal" not in titles

    # Filter by Hostel / Mess -> Annapurna Mess listing
    donor_filter.select_by_visible_text("Hostel / Mess")
    titles = _card_titles(app)
    assert "Chapati and dal" in titles
    assert "Veg biryani and raita" not in titles

    # Filter by donor type with no open listings -> empty state
    donor_filter.select_by_visible_text("Event / Wedding")
    assert len(app.find_elements(By.CSS_SELECTOR, "#list article.card")) == 0
    assert "No food matches" in app.find_element(By.CSS_SELECTOR, "#list .empty").text

    # Reset donor type filter and search by food keyword
    donor_filter.select_by_value("")
    search_box.clear()
    search_box.send_keys("biryani")
    titles = _card_titles(app)
    assert titles == ["Veg biryani and raita"]

    # Case-insensitive search by area
    search_box.clear()
    search_box.send_keys("vidyanagar")
    titles = _card_titles(app)
    assert titles == ["Chapati and dal"]

    # Search with no match
    search_box.clear()
    search_box.send_keys("zzzz-no-such-food")
    assert "No food matches" in app.find_element(By.CSS_SELECTOR, "#list .empty").text
