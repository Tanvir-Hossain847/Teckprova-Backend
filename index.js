const express = require('express');
const cors = require('cors');
require('dotenv').config();
const admin = require('firebase-admin');
const jwt = require('jsonwebtoken');
const port = process.env.PORT || 4000;
const app = express();
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');

// middlewere
app.use(cors());
app.use(express.json());

// Initialize Firebase Admin with service account
const serviceAccount = require('./FirebaseAdminSDK.json');

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

// JWT verification middleware
const verifyToken = async (req, res, next) => {
    try {
        const token = req.headers.authorization?.split(' ')[1];
        
        if (!token) {
            return res.status(401).send({ message: 'No token provided' });
        }

        // Verify Firebase ID token
        const decodedToken = await admin.auth().verifyIdToken(token);
        req.user = decodedToken;
        next();
    } catch (error) {
        return res.status(403).send({ message: 'Invalid or expired token' });
    }
};

// Admin verification middleware
const verifyAdmin = async (req, res, next) => {
    try {
        const email = req.user.email;
        
        // Check if user has admin custom claim
        const user = await admin.auth().getUserByEmail(email);
        
        if (user.customClaims?.admin === true) {
            next();
        } else {
            return res.status(403).send({ message: 'Forbidden: Admin access required' });
        }
    } catch (error) {
        return res.status(403).send({ message: 'Admin verification failed' });
    }
};

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@tanvir369.ymezqkm.mongodb.net/?appName=Tanvir369`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

app.get('/', (req, res) => {
    res.send("the server is running from port 4000");
});

async function run() {
    try {
        await client.connect();

        const AssetsMine = client.db("Tekprova");
        const collection = AssetsMine.collection("projects");

        // post operations (protected - admin only)
        app.post('/assets', verifyToken, verifyAdmin, async(req, res) => {
            const newAsset = req.body;
            const result = await collection.insertOne(newAsset);
            res.send(result);
        });

        //delete operations (protected - admin only)
        app.delete('/assets/:id', verifyToken, verifyAdmin, async(req, res) => {
            const id = req.params.id;
            const query = {_id: new ObjectId(id)};
            const result = await collection.deleteOne(query);
            res.send(result);
        });

        // update operations (protected - admin only)
        app.patch('/assets/:id', verifyToken, verifyAdmin, async (req, res) => {
            const id = req.params.id;
            const query = {_id: new ObjectId(id)};
            const updateNEW = req.body;
            const update = {
                $set: {
                    title: updateNEW.title,
                    price: updateNEW.price
                }
            };

            const result = await collection.updateOne(query, update);
            res.send(result);
        });

        //get operations (public)
        app.get('/assets', async (req, res) => {
            const cursor = collection.find().sort({price: 1});
            const result = await cursor.toArray();
            res.send(result);
        });

        //get a single (public)
        app.get('/assets/:id', async (req, res) => {
            const id = req.params.id;
            const query = {_id: new ObjectId(id)};
            const result = await collection.findOne(query);
            res.send(result);
        });

        // Set admin claim endpoint (protected - use carefully)
        app.post('/set-admin/:email', verifyToken, verifyAdmin, async (req, res) => {
            try {
                const email = req.params.email;
                const user = await admin.auth().getUserByEmail(email);
                await admin.auth().setCustomUserClaims(user.uid, { admin: true });
                res.send({ message: `Admin claim set for ${email}` });
            } catch (error) {
                res.status(400).send({ message: 'Failed to set admin claim', error: error.message });
            }
        });

        await client.db("admin").command({ ping: 1 });
        console.log("Pinged your deployment. You successfully connected to MongoDB!");
    } 
    finally {
        //  await client.close();
    }
}

run().catch(console.dir);

app.listen(port, () => {
    console.log(`this server is running on ${port}`);
});
