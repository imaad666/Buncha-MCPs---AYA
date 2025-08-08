// Minimal ABI for SaucerSwap v2 quoter + router
export const SAUCER_ABI = [
    // QuoterV2
    "function quoteExactInputSingle(address tokenIn,address tokenOut,uint24 fee,uint256 amountIn,uint160 sqrtPriceLimitX96) view returns (uint256 amountOut,uint160 sqrtPriceX96After,uint32 initializedTicksCrossed,uint256 gasEstimate)",
    // SwapRouter (exactInputSingle)
    "function exactInputSingle(tuple(address tokenIn,address tokenOut,uint24 fee,address recipient,uint256 deadline,uint256 amountIn,uint256 amountOutMinimum,uint160 sqrtPriceLimitX96)) payable returns (uint256 amountOut)",
    // ERC20 approve (optional)
    "function approve(address spender,uint256 amount) returns (bool)"
];
