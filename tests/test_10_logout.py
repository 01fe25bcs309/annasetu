from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC

from conftest import login_donor, login_ngo, nav_to, wait_for


def test_donor_and_ngo_logout_clear_sessions(app):
    # Log in as both donor and NGO
    login_donor(app, "9000000001", "1234")
    login_ngo(app, "9000000003", "1234")

    assert app.execute_script("return localStorage.getItem('as-d');")
    assert app.execute_script("return localStorage.getItem('as-n');")

    # Log out donor only
    nav_to(app, "donate")
    app.find_element(By.ID, "dlogout").click()
    wait_for(app).until(EC.visibility_of_element_located((By.ID, "dlogin-form")))
    assert not app.find_element(By.ID, "dme").is_displayed()
    assert app.execute_script("return localStorage.getItem('as-d');") is None
    # NGO should still be logged in
    assert app.execute_script("return localStorage.getItem('as-n');") is not None

    # Log out NGO
    nav_to(app, "ngo")
    app.find_element(By.ID, "logout").click()
    wait_for(app).until(EC.visibility_of_element_located((By.ID, "login-form")))
    assert not app.find_element(By.ID, "me").is_displayed()
    assert app.execute_script("return localStorage.getItem('as-n');") is None

    # Refresh page and verify both remain logged out
    app.refresh()
    nav_to(app, "donate")
    assert app.find_element(By.ID, "dlogin-form").is_displayed()
    nav_to(app, "ngo")
    assert app.find_element(By.ID, "login-form").is_displayed()
