import asyncio
import os
import httpx
from main import app
from services.symptom_mapper import map_symptoms_to_department


def test_symptom_mapper():
    cases = [
        ("Mere bachche ko teen din se bukhaar aur khansi hai", "Paediatrics", False),
        ("Mala taap ahe ani khokla", "General Medicine", False),
        ("Daant mein bahut dard hai", "Dental", False),
        ("Aankh laal ho gayi hai", "Eye", False),
        ("Garbhavastha checkup ke liye aana hai", "Gynaecology", False),
        ("Mujhe saans nahi aa rahi hai", None, True),
        ("Kuch ajeeb sa lag raha hai", "General Medicine", False),
    ]
    for text, exp_dept, exp_emg in cases:
        res = map_symptoms_to_department(text)
        assert res["department"] == exp_dept, f"Failed {text}: {res}"
        assert res["emergency"] == exp_emg, f"Failed emergency {text}: {res}"
    print("SYMPTOM_MAPPER: ALL 7 CASES PASSED")


async def test_api():
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as c:
        r = await c.get("/health")
        assert r.status_code == 200
        print("HEALTH:", r.json())

        r = await c.get("/api/departments")
        assert r.status_code == 200 and len(r.json()["departments"]) == 6
        print("DEPTS:", list(r.json()["departments"].keys()))

        r = await c.post(
            "/api/triage", json={"transcript": "Mere bachche ko bukhaar hai"}
        )
        assert r.status_code == 200 and r.json()["department"] == "Paediatrics"
        print("TRIAGE:", r.json())

        r = await c.get("/api/slots/Paediatrics/tomorrow")
        assert r.status_code == 200 and r.json()["available"] == 40
        print("SLOTS:", r.json())

        r = await c.post(
            "/api/book",
            json={"dept": "Paediatrics", "day": "tomorrow", "name": "Aarav", "age": "5"},
        )
        assert r.status_code == 200 and r.json()["token"] == 1
        print("BOOK:", r.json())

        r = await c.get("/api/queue/Paediatrics?your_token=40")
        assert (
            r.status_code == 200
            and r.json()["current_token"] == 30
            and r.json()["eta_minutes"] == 40
        )
        print("QUEUE:", r.json())


if __name__ == "__main__":
    test_symptom_mapper()
    asyncio.run(test_api())
    key = os.getenv("SARVAM_API_KEY", "")
    print("SARVAM_KEY_CONFIGURED:", bool(key and key != "your_sarvam_api_key_here"))
