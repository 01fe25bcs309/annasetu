import time

from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC

from conftest import login_donor, login_ngo, nav_to, set_datetime_local, wait_for, wait_for_toast


def test_full_listing_request_accept_pickup_deliver_workflow(app):
    food_name = f"Pulao tray {int(time.time())}"
    before_meals = int(app.find_element(By.ID, "s-meals").text.replace(",", ""))

    # 1. Donor logs in and posts a 30-meal listing
    login_donor(app, "9000000001", "1234")
    food_form = app.find_element(By.ID, "food-form")
    food_form.find_element(By.NAME, "food").send_keys(food_name)
    food_form.find_element(By.NAME, "meals").send_keys("30")
    set_datetime_local(app, food_form.find_element(By.NAME, "expires"), hours_from_now=4)
    food_form.find_element(By.CSS_SELECTOR, 'button[type="submit"]').click()

    wait_for(app).until(lambda d: d.current_url.endswith("#food"))
    wait_for_toast(app, "Food posted")

    # Verify new listing appears on Available food page
    card = wait_for(app).until(
        lambda d: next(
            (
                c
                for c in d.find_elements(By.CSS_SELECTOR, "#list article.card")
                if c.find_element(By.TAG_NAME, "h3").text == food_name
            ),
            None,
        )
    )
    assert "30 meals" in card.text

    # 2. NGO logs in and submits a partial request for 10 meals
    login_ngo(app, "9000000003", "1234")
    card = wait_for(app).until(
        lambda d: next(
            (
                c
                for c in d.find_elements(By.CSS_SELECTOR, "#list article.card")
                if c.find_element(By.TAG_NAME, "h3").text == food_name
            ),
            None,
        )
    )
    card.find_element(By.CSS_SELECTOR, "button[data-req]").click()

    req_box = wait_for(app).until(EC.visibility_of_element_located((By.ID, "reqbox")))
    req_form = req_box.find_element(By.ID, "req-form")
    meals_input = req_form.find_element(By.NAME, "meals")
    meals_input.clear()
    meals_input.send_keys("10")
    set_datetime_local(app, req_form.find_element(By.NAME, "time"), hours_from_now=1)
    req_form.find_element(By.CSS_SELECTOR, 'button[type="submit"]').click()
    wait_for_toast(app, "Request sent")

    # 3. Verify partial split on Track donations: 10 meals Requested, 20 meals Available
    nav_to(app, "track")

    def find_track_card(meals_label, status_label):
        return wait_for(app).until(
            lambda d: next(
                (
                    c
                    for c in d.find_elements(By.CSS_SELECTOR, "#track-list article.card")
                    if c.find_element(By.TAG_NAME, "h3").text == food_name
                    and meals_label in c.text
                    and status_label in c.text
                ),
                None,
            )
        )

    find_track_card("10 meals", "Requested")
    find_track_card("20 meals", "Available")

    # 4. Donor accepts the request (status 1 -> 2)
    req_card = find_track_card("10 meals", "Requested")
    req_card.find_element(By.CSS_SELECTOR, "button[data-adv]").click()
    wait_for_toast(app, "Accepted")
    acc_card = find_track_card("10 meals", "Accepted")

    # 5. NGO marks as picked up (status 2 -> 3)
    acc_card.find_element(By.CSS_SELECTOR, "button[data-adv]").click()
    wait_for_toast(app, "Picked up")
    picked_card = find_track_card("10 meals", "Picked up")

    # 6. NGO marks as delivered (status 3 -> 4)
    picked_card.find_element(By.CSS_SELECTOR, "button[data-adv]").click()
    wait_for_toast(app, "Delivered")
    find_track_card("10 meals", "Delivered")

    # 7. Verify "Who received what" table includes the completed delivery
    record_text = app.find_element(By.ID, "record").text
    assert food_name in record_text
    assert "Hope Kitchen" in record_text

    # 8. Verify Homepage impact counter increased by 10 delivered meals
    nav_to(app, "home")
    after_meals = int(app.find_element(By.ID, "s-meals").text.replace(",", ""))
    assert after_meals == before_meals + 10
