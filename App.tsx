import React, { useState, useMemo, useCallback, useRef } from 'react';
import { ExcelRow, Period, ChartDataPoint } from './types';
import { ChartComponent } from './components/ChartComponent';

// Declare SheetJS on window for TypeScript since it's loaded from a CDN
declare const XLSX: any;

const App: React.FC = () => {
    const [data, setData] = useState<ExcelRow[]>([]);
    const [headers, setHeaders] = useState<string[]>([]);
    const [fileName, setFileName] = useState<string>('');
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);

    const [dateCol, setDateCol] = useState<string>('');
    const [dimensionCol, setDimensionCol] = useState<string>('');
    const [metricCol, setMetricCol] = useState<string>('');
    const [period, setPeriod] = useState<Period>(Period.DAY);
    
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        setIsLoading(true);
        setError(null);
        setFileName(file.name);
        // Reset selections
        setData([]);
        setHeaders([]);
        setDateCol('');
        setDimensionCol('');
        setMetricCol('');

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const fileData = e.target?.result;
                const workbook = XLSX.read(fileData, { type: 'binary', cellDates: true });
                const sheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[sheetName];
                const jsonData: ExcelRow[] = XLSX.utils.sheet_to_json(worksheet);
                
                if (jsonData.length === 0) {
                    throw new Error("The selected sheet is empty.");
                }

                setData(jsonData);
                setHeaders(Object.keys(jsonData[0]));
            } catch (err) {
                console.error(err);
                setError(err instanceof Error ? err.message : "Failed to process the Excel file.");
                setFileName('');
            } finally {
                setIsLoading(false);
            }
        };
        reader.onerror = () => {
             setError("Failed to read the file.");
             setIsLoading(false);
        }
        reader.readAsBinaryString(file);
    };

    const { chartData, dimensions } = useMemo(() => {
        if (!data.length || !dateCol || !dimensionCol || !metricCol) {
            return { chartData: [], dimensions: [] };
        }

        setIsLoading(true);
        try {
            const groupedData: { [dateKey: string]: { [dimensionKey: string]: number } } = {};
            const uniqueDimensions = new Set<string>();

            for (const row of data) {
                const dateValue = row[dateCol];
                const dimensionValue = row[dimensionCol];
                const metricValue = row[metricCol];

                if (!(dateValue instanceof Date) || !dimensionValue || metricValue === undefined || metricValue === null) {
                    continue;
                }
                
                const validMetric = Number(metricValue);
                if (isNaN(validMetric)) continue;

                let dateKey: string;
                const d = new Date(dateValue);
                if(isNaN(d.getTime())) continue;

                if (period === Period.MONTH) {
                    dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                } else if (period === Period.WEEK) {
                    const firstDayOfWeek = new Date(d.setDate(d.getDate() - d.getDay()));
                    dateKey = `${firstDayOfWeek.getFullYear()}-${String(firstDayOfWeek.getMonth() + 1).padStart(2, '0')}-${String(firstDayOfWeek.getDate()).padStart(2, '0')}`;
                } else { // Day
                    dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                }

                const dimStr = String(dimensionValue);
                uniqueDimensions.add(dimStr);

                if (!groupedData[dateKey]) {
                    groupedData[dateKey] = {};
                }
                if (!groupedData[dateKey][dimStr]) {
                    groupedData[dateKey][dimStr] = 0;
                }
                groupedData[dateKey][dimStr] += validMetric;
            }

            const sortedDates = Object.keys(groupedData).sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
            
            const finalChartData: ChartDataPoint[] = sortedDates.map(date => {
                const dataPoint: ChartDataPoint = { date };
                for (const dim of uniqueDimensions) {
                    dataPoint[dim] = groupedData[date][dim] || 0;
                }
                return dataPoint;
            });

            setIsLoading(false);
            return { chartData: finalChartData, dimensions: Array.from(uniqueDimensions).sort() };

        } catch (err) {
            console.error(err);
            setError("Failed to process data for charting.");
            setIsLoading(false);
            return { chartData: [], dimensions: [] };
        }
    }, [data, dateCol, dimensionCol, metricCol, period]);

    const Selector: React.FC<{label: string, value: string, onChange: (val: string) => void, options: string[]}> = ({label, value, onChange, options}) => (
        <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{label}</label>
            <select
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="w-full bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm p-2 focus:ring-indigo-500 focus:border-indigo-500 disabled:opacity-50"
                disabled={!headers.length}
            >
                <option value="">Select a column</option>
                {options.map(header => <option key={header} value={header}>{header}</option>)}
            </select>
        </div>
    );
    
    return (
        <div className="min-h-screen flex flex-col">
            <header className="bg-white dark:bg-gray-800 shadow-md p-4">
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white text-center">Excel Time Series Visualizer</h1>
            </header>

            <main className="flex-grow container mx-auto p-4 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
                <aside className="lg:col-span-3">
                    <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 h-full">
                        <h2 className="text-lg font-semibold mb-4 border-b border-gray-200 dark:border-gray-700 pb-2">Controls</h2>
                        
                        <input type="file" ref={fileInputRef} onChange={handleFile} accept=".xlsx, .xls" className="hidden" />
                        <button 
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full bg-indigo-600 text-white font-bold py-2 px-4 rounded-md hover:bg-indigo-700 transition duration-300 flex items-center justify-center mb-4"
                        >
                           <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
                           {fileName ? 'Change File' : 'Upload Excel File'}
                        </button>
                        {fileName && <p className="text-sm text-center text-gray-500 dark:text-gray-400 mb-4 truncate">{fileName}</p>}
                        
                        <Selector label="Date Field" value={dateCol} onChange={setDateCol} options={headers} />
                        <Selector label="Dimension Field" value={dimensionCol} onChange={setDimensionCol} options={headers} />
                        <Selector label="Metric Field" value={metricCol} onChange={setMetricCol} options={headers} />
                        
                        <div className="mb-4">
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Time Period</label>
                            <select
                                value={period}
                                onChange={(e) => setPeriod(e.target.value as Period)}
                                className="w-full bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm p-2 focus:ring-indigo-500 focus:border-indigo-500 disabled:opacity-50"
                                disabled={!headers.length}
                            >
                                {Object.values(Period).map(p => <option key={p} value={p}>{p}</option>)}
                            </select>
                        </div>
                    </div>
                </aside>

                <section className="lg:col-span-9 bg-white dark:bg-gray-800 rounded-lg shadow p-6 flex items-center justify-center min-h-[60vh] relative">
                    {isLoading && (
                         <div className="absolute inset-0 bg-white/50 dark:bg-gray-800/50 flex flex-col items-center justify-center z-10 rounded-lg">
                            <svg className="animate-spin h-10 w-10 text-indigo-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            <p className="mt-4 text-lg">Processing data...</p>
                        </div>
                    )}
                    {error && (
                         <div className="text-center text-red-500">
                            <h3 className="text-lg font-bold">An Error Occurred</h3>
                            <p>{error}</p>
                        </div>
                    )}
                    {!isLoading && !error && (
                        <ChartComponent data={chartData} dimensions={dimensions} metric={metricCol} />
                    )}
                </section>
            </main>
        </div>
    );
};

export default App;
