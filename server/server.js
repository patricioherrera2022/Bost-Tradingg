import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { Connection, Keypair, PublicKey, VersionedTransaction } from '@solana/web3.js';
import fetch from 'cross-fetch';
import bs58 from 'bs58';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// CONFIGURACIÓN SOLANA
const RPC_URL = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
const connection = new Connection(RPC_URL);

if (!process.env.TRADING_PRIVATE_KEY) {
    console.warn("⚠️ ALERTA: No se encontró TRADING_PRIVATE_KEY en el archivo .env.");
    console.log("Asegúrate de tener un archivo llamado .env dentro de la carpeta server.");
}

// CARGAR BILLETERA
let wallet;
try {
    if (process.env.TRADING_PRIVATE_KEY) {
        wallet = Keypair.fromSecretKey(bs58.decode(process.env.TRADING_PRIVATE_KEY.trim()));
        console.log(`✅ Billetera Cargada: ${wallet.publicKey.toString()}`);
    }
} catch (error) {
    console.error("❌ Error cargando la clave privada. Asegúrate de que sea formato Base58 (Solflare export).", error);
}

const SOL_MINT = 'So11111111111111111111111111111111111111112';
const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const SECRET_PIN = process.env.SECRET_PIN || '52295229'; // PIN por defecto según User

// --- MIDDLEWARE ---
const authenticate = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (authHeader === `Bearer ${SECRET_PIN}`) {
        next();
    } else {
        res.status(401).json({ error: "Acceso Denegado. PIN incorrecto." });
    }
};

// --- ENDPOINTS ---

// 1. Validar PIN (Login)
app.post('/api/login', (req, res) => {
    const { pin } = req.body;
    if (pin === SECRET_PIN) {
        res.json({ success: true, token: SECRET_PIN });
    } else {
        res.status(401).json({ success: false, error: "PIN Inválido" });
    }
});

// 2. Obtener Balance (Protegido)
app.get('/api/balance', authenticate, async (req, res) => {
    if (!wallet) return res.status(500).json({ error: "Billetera no configurada" });
    
    try {
        // Balance SOL
        const solBalance = await connection.getBalance(wallet.publicKey);
        
        // Balance USDC
        const tokenAccounts = await connection.getParsedTokenAccountsByOwner(wallet.publicKey, {
            mint: new PublicKey(USDC_MINT)
        });
        
        let usdcBalance = 0;
        if (tokenAccounts.value.length > 0) {
            usdcBalance = tokenAccounts.value[0].account.data.parsed.info.tokenAmount.uiAmount || 0;
        }

        res.json({
            sol: solBalance / 1e9,
            usdc: usdcBalance,
            pubkey: wallet.publicKey.toString()
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 3. Ejecutar Swap (Jupiter - Protegido)
app.post('/api/order', authenticate, async (req, res) => {
    const { type, amount } = req.body; // type: 'LONG' (Comprar SOL) | 'SHORT' (Vender SOL)
    
    if (!wallet) return res.status(500).json({ error: "Billetera no configurada" });

    try {
        const inputMint = type === 'LONG' ? USDC_MINT : SOL_MINT;
        const outputMint = type === 'LONG' ? SOL_MINT : USDC_MINT;
        
        // El monto debe estar en las unidades mínimas del token (lamports para SOL, 6 decimales para USDC)
        const rawAmount = type === 'LONG' ? (amount * 1e6) : (amount * 1e9);

        console.log(`📡 Solicitando Quote a Jupiter V1: ${type} ${amount}...`);
        
        // 1. Obtener Quote
        const quoteUrl = `https://api.jup.ag/swap/v1/quote?inputMint=${inputMint}&outputMint=${outputMint}&amount=${Math.floor(rawAmount)}&slippageBps=50`;
        const quoteRes = await fetch(quoteUrl);
        
        if (!quoteRes.ok) {
            const errorText = await quoteRes.text();
            throw new Error(`Jupiter Quote Error (${quoteRes.status}): ${errorText}`);
        }

        const quoteResponse = await quoteRes.json();

        // 2. Obtener Transacción Serializada
        const swapRes = await fetch('https://api.jup.ag/swap/v1/swap', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                quoteResponse,
                userPublicKey: wallet.publicKey.toString(),
                wrapAndUnwrapSol: true,
            })
        });

        if (!swapRes.ok) {
            const errorText = await swapRes.text();
            throw new Error(`Jupiter Swap Error (${swapRes.status}): ${errorText}`);
        }

        const { swapTransaction } = await swapRes.json();
        if (!swapTransaction) throw new Error("No se recibió swapTransaction de Jupiter V1");

        // 3. Deserializar, Firmar y Enviar
        const swapTransactionBuf = Buffer.from(swapTransaction, 'base64');
        const transaction = VersionedTransaction.deserialize(swapTransactionBuf);
        transaction.sign([wallet]);

        const txid = await connection.sendRawTransaction(transaction.serialize(), {
            skipPreflight: true,
            maxRetries: 2
        });

        console.log(`🚀 Transacción enviada: https://solscan.io/tx/${txid}`);
        res.json({ success: true, txid });

    } catch (err) {
        console.error("❌ Error en el Swap:", err);
        res.status(500).json({ error: err.message });
    }
});

// 4. Retirar Fondos (Protegido)
app.post('/api/withdraw', authenticate, async (req, res) => {
    const { toAddress, amountSOL } = req.body;
    
    if (!wallet) return res.status(500).json({ error: "Billetera no configurada" });
    if (amountSOL > 20) return res.status(400).json({ error: "Límite de seguridad: máximo 20 SOL por retiro." });

    try {
        const destPubkey = new PublicKey(toAddress);
        const { SystemProgram, Transaction } = await import('@solana/web3.js'); // Redundante pero seguro para types
        
        const transaction = new Transaction().add(
            SystemProgram.transfer({
                fromPubkey: wallet.publicKey,
                toPubkey: destPubkey,
                lamports: Math.floor(amountSOL * 1e9),
            })
        );

        const signature = await connection.sendTransaction(transaction, [wallet]);
        console.log(`💸 Retiro ejecutado: ${signature}`);
        res.json({ success: true, txid: signature });
    } catch (err) {
        console.error("❌ Error en el Retiro:", err);
        res.status(500).json({ error: err.message });
    }
});

const PORT = 3001;
app.listen(PORT, () => {
    console.log(`🛰️ Solana Bridge activo en http://localhost:${PORT}`);
});
