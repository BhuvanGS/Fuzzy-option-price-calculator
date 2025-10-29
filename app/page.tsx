"use client"
import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { AlertCircle, CheckCircle2 } from "lucide-react"

// --- GLOFN Operations (Exactly from Meenakshi & Kennedy Paper) ---
const addGLOFN = (A: number[], B: number[]): number[] => A.map((v, i) => v + B[i])

const subGLOFN = (A: number[], B: number[]): number[] => A.map((v, i) => v - B[i])

const multiplyGLOFN = (A: number[], B: number[]): number[] => A.map((v, i) => v * B[i])

const divideGLOFN = (A: number[], B: number[]): number[] => A.map((v, i) => (B[i] !== 0 ? v / B[i] : 0))

const maxGLOFN = (A: number[], B: number[]): number[] => A.map((v, i) => Math.max(v, B[i]))

const powGLOFN = (A: number[], exp: number): number[] => A.map((v) => Math.pow(v, exp))

// --- Risk-Neutral Probability (FIXED: Continuous compounding) ---
const riskNeutralProbability = (r: number[], u: number[], d: number[], T: number, n: number): number[] => {
  const dt = T / n
  const exponential = r.map((ri) => Math.exp(ri * dt))
  const numerator = subGLOFN(exponential, d)
  const denominator = subGLOFN(u, d)
  const q = divideGLOFN(numerator, denominator)
  
  // CONSTRAIN q to valid probability range [0, 1]
  return q.map(qi => Math.max(0, Math.min(1, qi)))
}

// --- Fuzzy Binomial Tree (FIXED: Proper tree construction and continuous discounting) ---
function fuzzyBinomialTree(
  S: number[],
  K: number[],
  r: number[],
  u: number[],
  d: number[],
  T: number,
  n: number,
  type: "call" | "put",
): number[] {
  const dt = T / n
  const fuzzyLength = S.length

  // Calculate risk-neutral probability (FIXED: continuous compounding)
  const q = riskNeutralProbability(r, u, d, T, n)

  // FIXED: Use continuous discounting
  const discount = r.map((ri) => Math.exp(-ri * dt))

  // Initialize tree structure
  const tree: number[][][] = []

  // Step 1: Calculate terminal payoffs at maturity (time step n)
  for (let j = 0; j <= n; j++) {
    tree[j] = []
    for (let i = 0; i <= j; i++) {
      // FIXED: Proper stock price calculation using sequential multiplication
      let stockPrice = [...S]

      // Apply i up moves
      for (let up = 0; up < i; up++) {
        stockPrice = multiplyGLOFN(stockPrice, u)
      }

      // Apply (j - i) down moves
      for (let down = 0; down < j - i; down++) {
        stockPrice = multiplyGLOFN(stockPrice, d)
      }

      // Calculate payoff based on option type
      let payoff: number[]
      if (type === "call") {
        // Call payoff: max(S - K, 0)
        payoff = maxGLOFN(subGLOFN(stockPrice, K), new Array(fuzzyLength).fill(0))
      } else {
        // Put payoff: max(K - S, 0)
        payoff = maxGLOFN(subGLOFN(K, stockPrice), new Array(fuzzyLength).fill(0))
      }

      tree[j][i] = payoff
    }
  }

  // Step 2: Backward induction (FIXED: Proper risk-neutral valuation AND node connections)
  for (let j = n - 1; j >= 0; j--) {
    for (let i = 0; i <= j; i++) {
      // FIXED: Correct node connections - up move increases i, down move keeps i same
      const upValue = tree[j + 1][i + 1]  // Up move: i increases
      const downValue = tree[j + 1][i]    // Down move: i stays same

      // Expected value: q * V_up + (1-q) * V_down
      const qComplement = q.map((qi) => 1 - qi)
      const expected = addGLOFN(
        multiplyGLOFN(q, upValue),
        multiplyGLOFN(qComplement, downValue)
      )

      // FIXED: Proper continuous discounting
      tree[j][i] = multiplyGLOFN(expected, discount)
    }
  }

  return tree[0][0]
}

// --- Defuzzification (Definition 6 from Paper) ---
const octagonalDefuzzify = (fuzzyArray: number[], k: number): number => {
  if (fuzzyArray.length !== 8) return 0
  const [a1, a2, a3, a4, a5, a6, a7, a8] = fuzzyArray
  const leftSum = a1 + a2 + a3 + a4
  const rightSum = a5 + a6 + a7 + a8
  return (k * leftSum + (1 - k) * rightSum) / 4
}

// --- Profit / Loss Calculation ---
const calculateProfitLoss = (optionPrice: number, premium: number) => {
  const perShare = optionPrice - premium
  const perContract = perShare * 100
  return { perShare, perContract }
}

// --- Parse Input ---
const parseFuzzyInput = (input: string): number[] | null => {
  const values = input
    .split(",")
    .map((v) => Number.parseFloat(v.trim()))
    .filter((v) => !isNaN(v))
  return values.length === 8 ? values : null
}

// --- React Component ---
export default function OptionCalculator() {
  const [inputs, setInputs] = useState({
    S: "98.63,98.63,98.63,98.63,98.63,98.63,98.63,98.63",
K: "97.70,97.70,97.70,97.70,97.70,97.70,97.70,97.70",
r: "3.25,3.25,3.25,3.25,3.25,3.25,3.25,3.25",
u: "1.01,1.01,1.01,1.01,1.01,1.01,1.01,1.01",
d: "0.99,0.99,0.99,0.99,0.99,0.99,0.99,0.99",
T: "0.080556",
n: "29",
k: "0.5",
premium: "2.15,2.15,2.15,2.15,2.15,2.15,2.15,2.15",
  })

  const [optionType, setOptionType] = useState<"call" | "put">("call")
  const [result, setResult] = useState<any>(null)
  const [error, setError] = useState("")

  const handleInputChange = (field: string, value: string) => {
    setInputs((prev) => ({ ...prev, [field]: value }))
    setError("")
  }

  const handleCalculate = () => {
    setError("")

    const S = parseFuzzyInput(inputs.S)
    const K = parseFuzzyInput(inputs.K)
    const rPercent = parseFuzzyInput(inputs.r)
    const u = parseFuzzyInput(inputs.u)
    const d = parseFuzzyInput(inputs.d)
    const premium = parseFuzzyInput(inputs.premium)
    const T = Number.parseFloat(inputs.T)
    const n = Number.parseInt(inputs.n)
    const k = Number.parseFloat(inputs.k)

    if (!S || !K || !rPercent || !u || !d || !premium) {
      setError("All fuzzy inputs must contain exactly 8 numbers")
      return
    }
    if (isNaN(T) || T <= 0) {
      setError("Time to maturity must be positive")
      return
    }
    if (isNaN(n) || n < 1 || !Number.isInteger(n)) {
      setError("Number of periods must be a positive integer")
      return
    }
    if (isNaN(k) || k < 0 || k > 1) {
      setError("Defuzzification factor must be between 0 and 1")
      return
    }

    try {
      const r = rPercent.map((ri) => ri / 100)
      const fuzzyPrice = fuzzyBinomialTree(S, K, r, u, d, T, n, optionType)
      const defuzzifiedPrice = octagonalDefuzzify(fuzzyPrice, k)
      const defuzzifiedPremium = octagonalDefuzzify(premium, k)
      const pl = calculateProfitLoss(defuzzifiedPrice, defuzzifiedPremium)

      setResult({
        fuzzyPrice,
        defuzzifiedPrice,
        profitLossPerShare: pl.perShare,
        profitLossPerContract: pl.perContract,
      })
    } catch (err) {
      setError("Calculation error: " + (err instanceof Error ? err.message : "Unknown error"))
    }
  }

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">Fuzzy Binomial Option Calculator</h1>
          <p className="text-muted-foreground">
            Calculate option prices using fuzzy logic and the binomial model with continuous compounding
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Option Configuration</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="option-type">Option Type</Label>
                <Select value={optionType} onValueChange={(value) => setOptionType(value as "call" | "put")}>
                  <SelectTrigger id="option-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="call">Call Option</SelectItem>
                    <SelectItem value="put">Put Option</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Fuzzy Parameters</CardTitle>
            <CardDescription>Enter 8 comma-separated values for each parameter</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2">
              {["S", "K", "r", "u", "d", "premium"].map((field) => (
                <div key={field} className="space-y-2">
                  <Label htmlFor={field} className="text-sm font-medium">
                    {field === "S" && "Stock Price (S)"}
                    {field === "K" && "Strike Price (K)"}
                    {field === "r" && "Interest Rate (r) %"}
                    {field === "u" && "Up Factor (u)"}
                    {field === "d" && "Down Factor (d)"}
                    {field === "premium" && "Premium"}
                  </Label>
                  <Input
                    id={field}
                    type="text"
                    value={inputs[field as keyof typeof inputs]}
                    onChange={(e) => handleInputChange(field, e.target.value)}
                    placeholder="e.g., 1.0,1.1,1.2,1.3,1.4,1.5,1.6,1.7"
                    className="font-mono text-sm"
                  />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Calculation Parameters</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="time-to-maturity">Time to Maturity (T)</Label>
                <Input
                  id="time-to-maturity"
                  type="number"
                  step="0.000001"
                  value={inputs.T}
                  onChange={(e) => handleInputChange("T", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="periods">Number of Periods (n)</Label>
                <Input
                  id="periods"
                  type="number"
                  value={inputs.n}
                  onChange={(e) => handleInputChange("n", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="defuzzification">Defuzzification Factor (k)</Label>
                <Input
                  id="defuzzification"
                  type="number"
                  step="0.01"
                  min="0"
                  max="1"
                  value={inputs.k}
                  onChange={(e) => handleInputChange("k", e.target.value)}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <Button onClick={handleCalculate} size="lg" className="w-full">
          Calculate Option Price
        </Button>

        {result && (
          <Card className="border-green-200 bg-green-50 dark:border-green-900 dark:bg-green-950">
            <CardHeader>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-600 dark:text-green-400" />
                <CardTitle className="text-lg">Calculation Results</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1 rounded-lg bg-background p-3">
                    <p className="text-sm text-muted-foreground">Fuzzy Option Price</p>
                    <p className="font-mono text-sm">
                      [{result.fuzzyPrice.map((v: number) => v.toFixed(4)).join(", ")}]
                    </p>
                  </div>
                  <div className="space-y-1 rounded-lg bg-background p-3">
                    <p className="text-sm text-muted-foreground">Defuzzified Price</p>
                    <p className="text-xl font-bold text-green-600 dark:text-green-400">
                      ${result.defuzzifiedPrice.toFixed(4)}
                    </p>
                  </div>
                </div>
                <div className="border-t border-green-200 pt-4 dark:border-green-900">
                  <p className="mb-3 text-sm font-semibold">Profit/Loss Analysis</p>
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded-lg bg-background p-3">
                      <p className="text-xs text-muted-foreground">Per Share</p>
                      <p
                        className={`text-lg font-bold ${result.profitLossPerShare >= 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}
                      >
                        ${result.profitLossPerShare.toFixed(4)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-background p-3">
                      <p className="text-xs text-muted-foreground">Per Contract (100 shares)</p>
                      <p
                        className={`text-lg font-bold ${result.profitLossPerContract >= 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}
                      >
                        ${result.profitLossPerContract.toFixed(2)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}