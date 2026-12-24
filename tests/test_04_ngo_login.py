from selenium.webdriver.common.by import By

from conftest import login_ngo, nav_to, wait_for_toast


def test_ngo_login_with_valid_demo_credentials(app):
    login_ngo(app, phone="9000000003", pin="1234")

    # Successful NGO login redirects to #food and stores session token
    assert app.current_url.endswith("#food")
    token = app.execute_script("return localStorage.getItem('as-n');")
    assert token and len(token) > 10

    # Returning to #ngo shows logged-in NGO state
    nav_to(app, "ngo")
    assert app.find_element(By.ID, "me").is_displayed()
    assert app.find_element(By.ID, "me-name").text == "Logged in as Hope Kitchen"
    assert not app.find_element(By.ID, "login-form").is_displayed()


def test_ngo_login_rejects_wrong_pin(app):
    nav_to(app, "ngo")
    form = app.find_element(By.ID, "login-form")
    form.find_element(By.NAME, "phone").send_keys("9000000003")
    form.find_element(By.NAME, "pin").send_keys("0000")
    form.find_element(By.CSS_SELECTOR, 'button[type="submit"]').click()

    toast = wait_for_toast(app, "incorrect")
    assert "Phone or PIN is incorrect." in toast
    assert not app.find_element(By.ID, "me").is_displayed()
    assert app.execute_script("return localStorage.getItem('as-n');") is None
