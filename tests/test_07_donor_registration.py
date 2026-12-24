import time

from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import Select

from conftest import nav_to, wait_for, wait_for_toast


def test_donor_registration_and_duplicate_phone_rejection(app):
    # Generate a unique 10-digit phone number for this run
    phone = f"98{str(int(time.time() * 1000))[-8:]}"
    donor_name = "Green Leaf Cafe"

    nav_to(app, "donate")
    form = app.find_element(By.ID, "donor-form")
    form.find_element(By.NAME, "name").send_keys(donor_name)
    Select(form.find_element(By.NAME, "type")).select_by_visible_text("Restaurant")
    form.find_element(By.NAME, "phone").send_keys(phone)
    form.find_element(By.NAME, "area").send_keys("Gokul Road, Hubballi")
    form.find_element(By.NAME, "pin").send_keys("4321")
    form.find_element(By.CSS_SELECTOR, 'button[type="submit"]').click()

    wait_for(app).until(EC.visibility_of_element_located((By.ID, "dme")))
    assert app.find_element(By.ID, "dme-name").text == f"Logged in as {donor_name}"
    assert "Donor registered" in wait_for_toast(app, "registered")

    # Log out and verify duplicate registration with the same phone fails with 409
    app.find_element(By.ID, "dlogout").click()
    wait_for(app).until(EC.visibility_of_element_located((By.ID, "dlogin-form")))

    form = app.find_element(By.ID, "donor-form")
    form.find_element(By.NAME, "name").send_keys("Duplicate Cafe")
    form.find_element(By.NAME, "phone").send_keys(phone)
    form.find_element(By.NAME, "area").send_keys("Gokul Road, Hubballi")
    form.find_element(By.NAME, "pin").send_keys("1111")
    form.find_element(By.CSS_SELECTOR, 'button[type="submit"]').click()

    toast = wait_for_toast(app, "already registered")
    assert "already registered" in toast.lower()
