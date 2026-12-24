from selenium.webdriver.common.by import By

from conftest import login_donor, nav_to, wait_for_toast


def test_donor_login_with_valid_demo_credentials(app):
    login_donor(app, phone="9000000001", pin="1234")

    assert app.find_element(By.ID, "dme").is_displayed()
    assert app.find_element(By.ID, "dme-name").text == "Logged in as Annapurna Mess"
    assert not app.find_element(By.ID, "dlogin-form").is_displayed()
    assert app.find_element(By.ID, "dwho").text == "Donor: Annapurna Mess"

    token = app.execute_script("return localStorage.getItem('as-d');")
    assert token and len(token) > 10


def test_donor_login_rejects_wrong_pin(app):
    nav_to(app, "donate")
    form = app.find_element(By.ID, "dlogin-form")
    form.find_element(By.NAME, "phone").send_keys("9000000001")
    form.find_element(By.NAME, "pin").send_keys("9999")
    form.find_element(By.CSS_SELECTOR, 'button[type="submit"]').click()

    toast = wait_for_toast(app, "incorrect")
    assert "Phone or PIN is incorrect." in toast
    assert not app.find_element(By.ID, "dme").is_displayed()
    assert app.execute_script("return localStorage.getItem('as-d');") is None
