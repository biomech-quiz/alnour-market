/* ==========================================================================
   fb.js — تهيئة Firebase (Firestore + Auth)
   المشروع: al-nour-market (Spark)
   ========================================================================== */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js';
import {
  getFirestore, collection, doc, getDocs, getDoc, setDoc, addDoc, deleteDoc,
  query, orderBy, where, limit, onSnapshot, runTransaction, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import {
  getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';

export const firebaseConfig = {
  apiKey: 'AIzaSyAIPXshDnnxoL1rjuJojK_0Ufj7ggsVElU',
  authDomain: 'al-nour-market.firebaseapp.com',
  projectId: 'al-nour-market',
  storageBucket: 'al-nour-market.firebasestorage.app',
  messagingSenderId: '890491265059',
  appId: '1:890491265059:web:fb60ff02f73fea09265196'
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export {
  collection, doc, getDocs, getDoc, setDoc, addDoc, deleteDoc,
  query, orderBy, where, limit, onSnapshot, runTransaction, serverTimestamp,
  signInWithEmailAndPassword, signOut, onAuthStateChanged
};
