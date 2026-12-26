const express=require("express");
const cors=require("cors");
const dotenv=require("dotenv");
dotenv.config();
console.log("Node version:", process.version);
console.log("NODE_OPTIONS:", process.env.NODE_OPTIONS);

const app=express();
const{Pool}=require("pg")
const axios=require("axios");
const consumerKey=process.env.CONSUMER_KEY;
const consumerSecret=process.env.CONSUMER_SECRET;
const db = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
        rejectUnauthorized: false
    }
});
app.use(cors());
app.use(express.json());
app.get("/db-test", async (req, res)=>{try{
    const result=await db.query("SELECT NOW()");
    res.send("JUMSA database connected succesfully!");
} 
catch (error){
    console.error(error);
    res.status(500).send("Database connection failed");
}
})
app.get("/",( req, res)=>{
    res.send("JUMSA server is running successfully!");

});


async function getAccessToken() {
    if (!consumerKey || !consumerSecret) {
        throw new Error("Consumer Key or Consumer Secret is missing.");
    }

    const credentials = Buffer.from(
        `${consumerKey}:${consumerSecret}`
    ).toString("base64");

    try {
        const response = await axios.get(
            "https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials",
            {
                headers: {
                    Authorization: `Basic ${credentials}`
                }
            }
        );

        return response.data.access_token;

    } catch (error) {
        console.error("SAFARICOM OAUTH ERROR:", {
            message: error.message,
            code: error.code,
            hostname: error.hostname,
            causeCode: error.cause?.code,
            causeMessage: error.cause?.message,
            responseStatus: error.response?.status
        });

        throw error;
    }
}




async function stkPush(phone, amount) {
    const token = await getAccessToken();

    const shortcode = process.env.BUSINESS_SHORTCODE;
    const passkey = process.env.PASSKEY;
    const tillNumber = process.env.TILL_NUMBER;
    const callbackURL = process.env.MPESA_CALLBACK_URL;
    console.log({
    shortcodeLoaded: !!shortcode,
    passkeyLoaded: !!passkey,
    tillNumberLoaded: !!tillNumber,
    callbackURLLoaded: !!callbackURL
});

    if (!shortcode || !passkey || !tillNumber || !callbackURL) {
        throw new Error("M-Pesa configuration is incomplete.");
    }

    const date = new Date();

    const timestamp = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Africa/Nairobi",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23"
    }).format(date).replace(/\D/g, "");

    const password = Buffer.from(
        shortcode + passkey + timestamp
    ).toString("base64");

    const response = await axios.post(
        "https://api.safaricom.co.ke/mpesa/stkpush/v1/processrequest",
        {
            BusinessShortCode: shortcode,
            Password: password,
            Timestamp: timestamp,
            TransactionType: "CustomerBuyGoodsOnline",
            Amount: Number(amount),
            PartyA: phone,
            PartyB: tillNumber,
            PhoneNumber: phone,
            CallBackURL: callbackURL,
            AccountReference: "JUMSA-REG",
            TransactionDesc: "JUMSA REG"
        },
        {
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json"
            }
        }
    );

    return response.data;
}
const PORT=process.env.PORT || 3000;
app.post("/register-member", async (req, res) => {
    let contributionId;

    try {
        const { full_name, student_type, phone_number } = req.body;

        if (!full_name || !student_type || !phone_number) {
            return res.status(400).json({
                message: "Please provide your name, category and M-Pesa number."
            });
        }

        if (!["Continuing Student", "Fresher"].includes(student_type)) {
            return res.status(400).json({
                message: "Invalid student category."
            });
        }

        // Validate and format Kenyan phone number
        let phone = phone_number.replace(/\D/g, "");

        if (/^0[17]\d{8}$/.test(phone)) {
            phone = "254" + phone.substring(1);
        } else if (!/^254[17]\d{8}$/.test(phone)) {
            return res.status(400).json({
                message: "Enter a valid Safaricom number."
            });
        }

        // Determine registration fee on the server
        const amount = student_type === "Fresher" ? 300 : 200;

        // Save student
        const memberResult = await db.query(
            `INSERT INTO members (full_name, student_type)
             VALUES ($1, $2)
             RETURNING id`,
            [full_name.trim(), student_type]
        );

        const memberId = memberResult.rows[0].id;

        // Save pending contribution
        const contributionResult = await db.query(
            `INSERT INTO contributions
             (member_id, contribution_type, amount, phone_number, payment_status)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING id`,
            [memberId, "Registration", amount, phone, "Pending"]
        );

        contributionId = contributionResult.rows[0].id;

        // Request M-Pesa STK Push
        const payment = await stkPush(phone, amount);

        if (!payment.CheckoutRequestID) {
            throw new Error("Safaricom did not return a Checkout Request ID.");
        }

        // Save M-Pesa transaction details
        await db.query(
            `INSERT INTO mpesa_transactions
             (contribution_id, merchant_request_id, checkout_request_id)
             VALUES ($1, $2, $3)`,
            [
                contributionId,
                payment.MerchantRequestID,
                payment.CheckoutRequestID
            ]
        );

        res.status(202).json({
            success: true,
            message: "Payment request sent. Check your phone and enter your M-Pesa PIN.",
            checkoutRequestID: payment.CheckoutRequestID
        });

    } catch (error) {
        console.error(
            "Registration payment error:",
            error.response?.data || error.message
        );

        if (contributionId) {
            await db.query(
                `UPDATE contributions
                 SET payment_status = 'Failed'
                 WHERE id = $1`,
                [contributionId]
            ).catch(console.error);
        }

        res.status(500).json({
            success: false,
            message: "Registration or payment request failed."
        });
    }
});

app.post("/pay-ramadan", async (req, res) => {
    let contributionId;

    try {
        const { full_name, phone_number, amount } = req.body;

        if (!full_name || !phone_number) {
            return res.status(400).json({
                message: "Please provide your name and M-Pesa number."
            });
        }

        let phone = phone_number.replace(/\D/g, "");

        if (/^0[17]\d{8}$/.test(phone)) {
            phone = "254" + phone.substring(1);
        } else if (!/^254[17]\d{8}$/.test(phone)) {
            return res.status(400).json({
                message: "Enter a valid M-Pesa number."
            });
        }

        const contributionAmount = Number(amount);

if (!Number.isInteger(contributionAmount) || contributionAmount < 2500) {
    return res.status(400).json({
        message: "Ramadan contribution must be at least KSh 2,500."
    });
}

        const result = await db.query(
            `INSERT INTO contributions
             (contributor_name, contribution_type, amount, phone_number, payment_status)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING id`,
            [full_name.trim(), "Ramadan", contributionAmount, phone, "Pending"]
        );

        contributionId = result.rows[0].id;

        const payment = await stkPush(phone, amount);

        if (!payment.CheckoutRequestID) {
            throw new Error("Safaricom did not return a Checkout Request ID.");
        }

        await db.query(
            `INSERT INTO mpesa_transactions
             (contribution_id, merchant_request_id, checkout_request_id)
             VALUES ($1, $2, $3)`,
            [
                contributionId,
                payment.MerchantRequestID,
                payment.CheckoutRequestID
            ]
        );

        res.status(202).json({
            success: true,
            message: "Ramadan payment request sent. Check your phone and enter your M-Pesa PIN."
        });

    } catch (error) {
        console.error(
            "Ramadan payment error:",
            error.response?.data || error.message
        );

        if (contributionId) {
            await db.query(
                `UPDATE contributions
                 SET payment_status = 'Failed'
                 WHERE id = $1`,
                [contributionId]
            ).catch(console.error);
        }

        res.status(500).json({
            success: false,
            message: "Ramadan payment request failed."
        });
    }
});

app.post("/pay-sadaqah", async (req, res) => {
    let contributionId;

    try {
        const { full_name, amount, phone_number } = req.body;

        if (!full_name || !amount || !phone_number) {
            return res.status(400).json({
                message: "Please provide your name, amount and M-Pesa number."
            });
        }

        const contributionAmount = Number(amount);

        if (!Number.isInteger(contributionAmount) || contributionAmount < 20) {
            return res.status(400).json({
                message: "Friday Sadaqah must be at least KSh 20."
            });
        }

        let phone = phone_number.replace(/\D/g, "");

        if (/^0[17]\d{8}$/.test(phone)) {
            phone = "254" + phone.substring(1);
        } else if (!/^254[17]\d{8}$/.test(phone)) {
            return res.status(400).json({
                message: "Enter a valid M-Pesa number."
            });
        }

        const result = await db.query(
            `INSERT INTO contributions
             (contributor_name, contribution_type, amount, phone_number, payment_status)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING id`,
            [full_name.trim(), "Friday Sadaqah", contributionAmount, phone, "Pending"]
        );

        contributionId = result.rows[0].id;

        const payment = await stkPush(phone, contributionAmount);

        if (!payment.CheckoutRequestID) {
            throw new Error("Safaricom did not return a Checkout Request ID.");
        }

        await db.query(
            `INSERT INTO mpesa_transactions
             (contribution_id, merchant_request_id, checkout_request_id)
             VALUES ($1, $2, $3)`,
            [
                contributionId,
                payment.MerchantRequestID,
                payment.CheckoutRequestID
            ]
        );

        res.status(202).json({
            success: true,
            message: "Friday Sadaqah payment request sent. Check your phone and enter your M-Pesa PIN."
        });

    } catch (error) {
        console.error(
            "Friday Sadaqah payment error:",
            error.response?.data || error.message
        );

        if (contributionId) {
            await db.query(
                `UPDATE contributions
                 SET payment_status = 'Failed'
                 WHERE id = $1`,
                [contributionId]
            ).catch(console.error);
        }

        res.status(500).json({
            success: false,
            message: "Friday Sadaqah payment request failed."
        });
    }
});

app.post("/callback", async (req, res) => {
    const client = await db.connect();

    try {
        const callbackData = req.body.Body?.stkCallback;

        if (!callbackData) {
            return res.status(400).json({
                ResultCode: 1,
                ResultDesc: "Invalid callback data"
            });
        }

        const checkoutRequestID = callbackData.CheckoutRequestID;

        await client.query("BEGIN");

        const transaction = await client.query(
            `SELECT contribution_id
             FROM mpesa_transactions
             WHERE checkout_request_id = $1
             FOR UPDATE`,
            [checkoutRequestID]
        );

        if (transaction.rows.length === 0) {
            await client.query("ROLLBACK");

            return res.status(200).json({
                ResultCode: 0,
                ResultDesc: "Unknown callback received"
            });
        }

        const contributionId = transaction.rows[0].contribution_id;

        if (callbackData.ResultCode === 0) {
            const items = callbackData.CallbackMetadata?.Item || [];

            const receipt = items.find(
                item => item.Name === "MpesaReceiptNumber"
            )?.Value;

            if (!receipt) {
                throw new Error("M-Pesa receipt number is missing.");
            }

            await client.query(
                `UPDATE contributions
                 SET payment_status = 'Paid',
                     mpesa_receipt = $1
                 WHERE id = $2
                 AND payment_status = 'Pending'`,
                [receipt, contributionId]
            );

        } else {
            await client.query(
                `UPDATE contributions
                 SET payment_status = 'Failed'
                 WHERE id = $1
                 AND payment_status = 'Pending'`,
                [contributionId]
            );
        }

        await client.query(
            `UPDATE mpesa_transactions
             SET result_code = $1,
                 result_description = $2
             WHERE checkout_request_id = $3`,
            [
                String(callbackData.ResultCode),
                callbackData.ResultDesc,
                checkoutRequestID
            ]
        );

        await client.query("COMMIT");

        res.status(200).json({
            ResultCode: 0,
            ResultDesc: "Accepted"
        });

    } catch (error) {
        await client.query("ROLLBACK").catch(() => {});

        console.error("JUMSA callback error:", error.message);

        res.status(500).json({
            ResultCode: 1,
            ResultDesc: "Callback processing failed"
        });

    } finally {
        client.release();
    }
});
app.get("/payment-records", async (req, res) => {
    try {
        const result = await db.query(`
            SELECT
                COALESCE(c.contributor_name, m.full_name) AS full_name,
                c.contribution_type,
                c.amount,
                c.payment_status
            FROM contributions c
            LEFT JOIN members m ON c.member_id = m.id
            ORDER BY c.created_at DESC
        `);

        res.json(result.rows);

    } catch (error) {
        console.error("Payment records error:", error.message);

        res.status(500).json({
            message: "Unable to retrieve payment records."
        });
    }
});

app.listen(PORT, ()=>{
    console.log ("JUMSA server running on port" + PORT);
});
