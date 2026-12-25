const registrationForm = document.getElementById("registrationForm");

if (registrationForm) {
    registrationForm.addEventListener("submit", async function(event) {
        event.preventDefault();

        const full_name = document.getElementById("fullName").value;
        const student_type = document.getElementById("studentType").value;
        const phone_number = document.getElementById("phoneNumber").value;

        try {
            const response = await fetch("http://localhost:3000/register-member", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    full_name: full_name,
                    student_type: student_type,
                    phone_number: phone_number
                })
            });

            const data = await response.json();

            const message = document.getElementById("registrationMessage");

message.textContent = data.message;

if (response.ok) {
    message.style.color = "green";
    registrationForm.reset();
} else {
    message.style.color = "red";
}

        } catch (error) {
            console.error(error);
            alert("Unable to connect to the server.");
        }
    });
}

const ramadanForm = document.getElementById("ramadanForm");

if (ramadanForm) {
    ramadanForm.addEventListener("submit", async function(event) {
        event.preventDefault();

        const full_name = document.getElementById("ramadanName").value;
        const phone_number = document.getElementById("ramadanPhone").value;
        const amount = document.getElementById("ramadanAmount").value;

        const message = document.getElementById("ramadanMessage");

        message.textContent = "Processing your request...";

        try {
            const response = await fetch("http://localhost:3000/pay-ramadan", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    full_name: full_name,
                    phone_number: phone_number,
                    amount: amount
                })
            });

            const data = await response.json();

            message.textContent = data.message;
            message.style.color = response.ok ? "green" : "red";

            if (response.ok) {
                ramadanForm.reset();
            }

        } catch (error) {
            console.error(error);
            message.textContent = "Unable to connect to the server.";
            message.style.color = "red";
        }
    });
}
const sadaqahForm = document.getElementById("sadaqahForm");

if (sadaqahForm) {
    sadaqahForm.addEventListener("submit", async function(event) {
        event.preventDefault();

        const full_name = document.getElementById("sadaqahName").value;
        const amount = document.getElementById("sadaqahAmount").value;
        const phone_number = document.getElementById("sadaqahPhone").value;

        const message = document.getElementById("sadaqahMessage");

        message.textContent = "Processing your request...";

        try {
            const response = await fetch("http://localhost:3000/pay-sadaqah", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    full_name: full_name,
                    amount: amount,
                    phone_number: phone_number
                })
            });

            const data = await response.json();

            message.textContent = data.message;
            message.style.color = response.ok ? "green" : "red";

            if (response.ok) {
                sadaqahForm.reset();
            }

        } catch (error) {
            console.error(error);
            message.textContent = "Unable to connect to the server.";
            message.style.color = "red";
        }
    });
}