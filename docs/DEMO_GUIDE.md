# Demo guide and judge Q&A

## Before you present
1. `run.bat` (Windows) or `./run.sh`. The first start prints a generated admin password in the log (or set `EMO_ADMIN_PASSWORD`). Open http://localhost:8000, sign in, and check **● BACKEND CONNECTED**.
2. Open http://localhost:8000/monitor.html on a second screen or phone (same Wi-Fi: use the laptop's IP).
3. Click anywhere on the page once so the browser allows sound. Keep "Voice assistant: Junction alerts" and "🚨 Siren sound" on.
4. If the laptop is slow, set Traffic density to Heavy instead of Rush hour.

## Talking points
* **Hook:** "An ambulance doesn't lose time at a red light, it loses time behind the queue the red light built."
* **Problem + solution:** existing systems turn the light green when the ambulance is close, and the ambulance still waits
  behind stopped cars. We predict arrival 1–2 junctions early and release the queue first.
* **Proof:** the Junction Lens shows each step; the report shows queues cleared, seconds of lane-clear margin, and time saved per ambulance.
* **Fairness:** payback green gives the cross street its time back.
* **Fleet:** 5 ambulances, 5 hospitals, zero conflicting greens.
* **Security:** server-signed tokens; forged or replayed requests are rejected (show ⛔ Fake priority request).
* **City value:** the time-loss heatmap tells the city where to put cameras, lanes or drainage fixes.

## Likely questions
| Question | Answer |
|---|---|
| Is the AI real? | Prediction, vision and decisions are simulated models with transparent formulas (labelled SIMULATED). The backend security and storage are real. A trained model can replace the prediction module without changing the rest. |
| Does it control real signals? | No. The controller interface is modelled on how city ITMS controllers accept priority requests; deployment would need the city's API and approval. |
| Hasn't queue clearance been done? | Yes, in research (e.g. queue-discharge-based preemption, IFAC 2020; Toronto connected-vehicle study; green-light compensation, 2024). Our contribution is putting it together with fleet coordination, hospital choice, enforcement, event modes and an explainable lens, tuned for dense Indian traffic. |
| What if the network fails? | Signals drop to local safe mode, finish their phase, block remote commands, then resynchronise (shown in the demo). |
| What about other road users? | Life-vs-City engine refuses overrides that cost the city more than they save the patient, and payback green compensates the cross street. |
| What about fake ambulances? | Only registered vehicles with a server-signed, unexpired token for an active mission, a fresh timestamp and an unused nonce are accepted. |

## Known limitations (be upfront)
* The "Traditional preemption" ghost in the Ghost race is an analytic estimate and ignores red-light queues and
  blocking drivers, so it can look better than reality.
* Road geometry is a simplified grid with real Mysuru junction names, not real map data.
* Hospital beds/ICU values are demo numbers.
* Voice uses the browser's speech engine; Kannada needs a Kannada voice installed and translated phrases.
