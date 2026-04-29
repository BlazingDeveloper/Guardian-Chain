export default {
    solidity: "0.8.20",
    networks: {
      sepolia: {
        type: "http",   // ✅ REQUIRED in Hardhat v3
        url: "https://eth-sepolia.g.alchemy.com/v2/YOUR_ALCHEMY_KEY",
        accounts: ["REMOVED"]
      }
    }
  };