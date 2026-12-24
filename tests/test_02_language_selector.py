from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import Select

from conftest import nav_to, wait_for


def test_language_selector_switches_english_hindi_kannada(app):
    lang_select = Select(app.find_element(By.ID, "lang"))
    assert lang_select.first_selected_option.get_attribute("value") == "en"
    assert app.find_element(By.CSS_SELECTOR, 'nav a[data-v="home"]').text == "Dashboard"

    # Switch to Hindi
    lang_select.select_by_value("hi")
    wait_for(app).until(
        lambda d: d.find_element(By.TAG_NAME, "html").get_attribute("lang") == "hi"
    )
    assert app.find_element(By.CSS_SELECTOR, 'nav a[data-v="home"]').text == "डैशबोर्ड"
    assert "बचा हुआ भोजन" in app.find_element(By.CSS_SELECTOR, "#v-home h1").text
    assert app.execute_script("return localStorage.getItem('annasetu-lang');") == "hi"

    # Verify search placeholder translates too
    nav_to(app, "food")
    assert (
        app.find_element(By.ID, "f-q").get_attribute("placeholder")
        == "भोजन या इलाका खोजें"
    )

    # Switch to Kannada
    Select(app.find_element(By.ID, "lang")).select_by_value("kn")
    wait_for(app).until(
        lambda d: d.find_element(By.TAG_NAME, "html").get_attribute("lang") == "kn"
    )
    assert app.find_element(By.CSS_SELECTOR, 'nav a[data-v="home"]').text == "ಮುಖಪುಟ"
    assert (
        app.find_element(By.ID, "f-q").get_attribute("placeholder")
        == "ಆಹಾರ ಅಥವಾ ಪ್ರದೇಶ ಹುಡುಕಿ"
    )

    # Switch back to English
    Select(app.find_element(By.ID, "lang")).select_by_value("en")
    wait_for(app).until(
        lambda d: d.find_element(By.TAG_NAME, "html").get_attribute("lang") == "en"
    )
    assert app.find_element(By.CSS_SELECTOR, 'nav a[data-v="home"]').text == "Dashboard"
    assert (
        app.find_element(By.ID, "f-q").get_attribute("placeholder")
        == "Search food or area"
    )
