const { Pool } = require("pg");
require("dotenv").config();

const db = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
        rejectUnauthorized: false
    }
});

async function createTables() {
    try {
        await db.query(`
            CREATE TABLE IF NOT EXISTS members (
                id SERIAL PRIMARY KEY,
                full_name VARCHAR(150) NOT NULL,
                student_type VARCHAR(30) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);

        await db.query(`
    ALTER TABLE contributions
    ADD COLUMN IF NOT EXISTS contributor_name VARCHAR(150);
`);
        await db.query(`
    CREATE TABLE IF NOT EXISTS contributions (
        id SERIAL PRIMARY KEY,
        member_id INTEGER REFERENCES members(id),
        contribution_type VARCHAR(50) NOT NULL,
        amount NUMERIC(10, 2) NOT NULL,
        phone_number VARCHAR(20),
        mpesa_receipt VARCHAR(50) UNIQUE,
        payment_status VARCHAR(20) DEFAULT 'Pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
`);
//add mpesa table


// ADD THE M-PESA TABLE HERE

await db.query(`
    CREATE TABLE IF NOT EXISTS mpesa_transactions (
        id SERIAL PRIMARY KEY,
        contribution_id INTEGER REFERENCES contributions(id),
        merchant_request_id VARCHAR(100),
        checkout_request_id VARCHAR(100) UNIQUE,
        result_code VARCHAR(20),
        result_description TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
`);

console.log("All JUMSA Database tables created successfully!");



    } catch (error) {
        console.error("Error creating table:", error);
    } finally {
        await db.end();
    }
}

createTables();