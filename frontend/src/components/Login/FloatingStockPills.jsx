import { motion } from "framer-motion";
import { TrendingUp, Zap } from "lucide-react";

const STOCK_DATA = [
  { symbol: "NVDA", price: "$148.50", change: "+6.85%", tag: "AI Alpha" },
  { symbol: "AAPL", price: "$234.80", change: "+3.42%", tag: "Breakout" },
  { symbol: "TSLA", price: "$342.10", change: "+4.18%", tag: "Volume Spike" },
  { symbol: "MSFT", price: "$428.90", change: "+2.31%", tag: "Cloud Surge" },
];

export default function FloatingStockPills() {
  return (
    <div className="floating-pills-container">
      {/* Top-Left Agent Intelligence Badge inside Visual Stage */}
      <motion.div
        className="floating-intel-pill glass-card"
        animate={{ y: [0, -4, 0] }}
        transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
      >
        <div className="intel-pill-header">
          <div className="agent-pulse-dot" />
          <span className="intel-pill-title">AI AGENT CONSENSUS</span>
          <span className="intel-pill-badge">BULLISH 92%</span>
        </div>
        <div className="intel-pill-sub">
          <Zap size={11} color="#00ff87" style={{ marginRight: "4px" }} />
          <span>4 Agents Reconciled • Alpha High</span>
        </div>
      </motion.div>

      {/* Right-Aligned Non-Overlapping Ticker Stack */}
      <div className="floating-pills-stack">
        {STOCK_DATA.map((item, idx) => (
          <motion.div
            key={item.symbol}
            className="stock-pill glass-card"
            animate={{ y: [0, -4, 0] }}
            transition={{
              duration: 4.5 + idx * 0.6,
              repeat: Infinity,
              ease: "easeInOut",
              delay: idx * 0.25,
            }}
            whileHover={{ scale: 1.04, x: -3 }}
          >
            <div className="pill-header">
              <span className="pill-symbol">{item.symbol}</span>
              <span className="pill-tag">{item.tag}</span>
            </div>
            <div className="pill-body">
              <span className="pill-price">{item.price}</span>
              <span className="pill-change">
                <TrendingUp size={13} style={{ marginRight: "3px" }} />
                {item.change}
              </span>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
