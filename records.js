async function loadPaymentRecords() {
    try {
    const response = await fetch("https://jumsa-backend.onrender.com/payment-records");

        if (!response.ok) {
            throw new Error("Unable to load payment records.");
        }

        const records = await response.json();

        const registration = document.getElementById("registrationRecords");
        const ramadan = document.getElementById("ramadanRecords");
        const sadaqah = document.getElementById("sadaqahRecords");

        registration.innerHTML = "";
        ramadan.innerHTML = "";
        sadaqah.innerHTML = "";

        records.forEach(record => {
            const row = document.createElement("tr");

            const name = document.createElement("td");
            name.textContent = record.full_name || "Contributor";

            const category = document.createElement("td");
            category.textContent = record.contribution_type;

            const amount = document.createElement("td");
            amount.textContent = "KSh " + Number(record.amount).toLocaleString();

            const status = document.createElement("td");
            status.textContent = record.payment_status;

            row.append(name, category, amount, status);

            if (record.contribution_type === "Registration") {
                registration.appendChild(row);
            } else if (record.contribution_type === "Ramadan") {
                ramadan.appendChild(row);
            } else if (record.contribution_type === "Friday Sadaqah") {
                sadaqah.appendChild(row);
            }
        });

        if (!registration.children.length) {
            registration.innerHTML = '<tr><td colspan="4">No records yet</td></tr>';
        }

        if (!ramadan.children.length) {
            ramadan.innerHTML = '<tr><td colspan="3">No records yet</td></tr>';
        }

        if (!sadaqah.children.length) {
            sadaqah.innerHTML = '<tr><td colspan="3">No records yet</td></tr>';
        }

    } catch (error) {
        console.error(error);
        alert("Unable to load payment records. Please try again later.");
    }
}

loadPaymentRecords();
