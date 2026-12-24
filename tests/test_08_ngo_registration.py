import time

from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC

from conftest import nav_to, wait_for, wait_for_toast


def test_ngo_registration_and_duplicate_phone_rejection(app):
    # Generate a unique 10-digit phone number for this run
    phone = f"97{str(int(time.time() * 1000))[-8:]}"
    ngo_name = "Asha Foundation"

    nav_to(app, "ngo")
    form = app.find_element(By.ID, "ngo-form")
    form.find_element(By.NAME, "name").send_keys(ngo_name)
    form.find_element(By.NAME, "person").send_keys("Priya Rao")
    form.find_element(By.NAME, "phone").send_keys(phone)
    form.find_element(By.NAME, "area").send_keys("Keshwapur, Hubballi")
    form.find_element(By.NAME, "people").send_keys("80")
    form.find_element(By.NAME, "pin").send_keys("5678")
    form.find_element(By.CSS_SELECTOR, 'button[type="submit"]').click()

    wait_for(app).until(lambda d: d.current_url.endswith("#food"))
    assert "NGO registered" in wait_for_toast(app, "registered")

    # Confirm logged-in state on NGO view
    nav_to(app, "ngo")
    assert app.find_element(By.ID, "me").is_displayed()
    assert app.find_element(By.ID, "me-name").text == f"Logged in as {ngo_name}"

    # Log out and verify duplicate registration with the same phone fails with 409
    app.find_element(By.ID, "logout").click()
    wait_for(app).until(EC.visibility_of_element_located((By.ID, "login-form")))

    form = app.find_element(By.ID, "ngo-form")
    form.find_element(By.NAME, "name").send_keys("Duplicate NGO")
    form.find_element(By.NAME, "person").send_keys("Test")
    form.find_element(By.NAME, "phone").send_keys(phone)
    form.find_element(By.NAME, "area").send_keys("Keshwapur, Hubballi")
    form.find_element(By.NAME, "people").send_keys("50")
    form.find_element(By.NAME, "pin").send_keys("2222")
    form.find_element(By.CSS_SELECTOR, 'button[type="submit"]').click()

    toast = wait_for_toast(app, "already registered")
    assert "already registered" in toast.lower()
