"""
Backend — Python Flask

Receives JSON submissions from the Express frontend over the shared Docker
network, validates them, processes them, and returns JSON responses.

Bound to host 0.0.0.0 so OTHER DOCKER CONTAINERS can reach it.
"""

from flask import Flask, jsonify, request

app = Flask(__name__)


@app.route("/", methods=["GET"])
def index():
    """Health-check route to verify the Flask backend is running."""
    return jsonify({"status": "running", "service": "flask-backend"}), 200


@app.route("/submit", methods=["POST"])
def submit():
    """Accept {name, email} JSON, validate it, process it, respond."""
    # request.get_json(silent=True) returns None if the body is missing,
    # malformed, or not application/json — no exception is raised.
    data = request.get_json(silent=True)

    # 1. The body must be a valid JSON object.
    if not isinstance(data, dict):
        return (
            jsonify(
                {
                    "success": False,
                    "error": "Request body must be valid JSON containing 'name' and 'email'.",
                }
            ),
            400,
        )

    name = data.get("name")
    email = data.get("email")

    # 2. Presence validation — both fields must exist and be non-empty.
    if not name or not name.strip():
        return jsonify({"success": False, "error": "Name is required."}), 400

    if not email or not email.strip():
        return jsonify({"success": False, "error": "Email is required."}), 400

    name = name.strip()
    email = email.strip()

    # 3. Simple format validation.
    if len(name) > 100:
        return (
            jsonify({"success": False, "error": "Name must be 100 characters or fewer."}),
            400,
        )

    if (
        "@" not in email
        or "." not in email.split("@")[-1]
        or email.startswith("@")
        or email.endswith("@")
        or " " in email
    ):
        return (
            jsonify({"success": False, "error": "Please provide a valid email address."}),
            400,
        )

    # 4. Process the submitted data (simple example: build a normalized record).
    local_part = email.split("@")[0]
    processed = {
        "name": name,
        "email": email.lower(),
        "username": local_part,
        "greeting": f"Hello, {name}! Your data was processed successfully.",
    }

    # 5. Success response.
    return (
        jsonify(
            {
                "success": True,
                "message": "Data submitted successfully",
                "data": processed,
            }
        ),
        201,
    )


if __name__ == "__main__":
    # 0.0.0.0 makes Flask reachable from other containers on the Docker network.
    app.run(host="0.0.0.0", port=5000, debug=False)
