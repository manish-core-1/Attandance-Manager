import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBvPQfcN2jSE4r5MvGv5CilHdlv3_L7QvI",
  authDomain: "attendance-c4b18.firebaseapp.com",
  projectId: "attendance-c4b18",
  storageBucket: "attendance-c4b18.firebasestorage.app",
  messagingSenderId: "87331668171",
  appId: "1:87331668171:web:484b50aa3e9f8832ae5b4e"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function checkUsers() {
  console.log("Checking Firestore for users...");
  try {
    const querySnapshot = await getDocs(collection(db, "users"));
    if (querySnapshot.empty) {
      console.log("No users found in the database. Tokens are NOT being saved.");
    } else {
      querySnapshot.forEach((doc) => {
        console.log(`User ID: ${doc.id}`);
        console.log("Data:", JSON.stringify(doc.data(), null, 2));
      });
    }
  } catch (err) {
    console.error("Error fetching users:", err);
  }
}

checkUsers();
