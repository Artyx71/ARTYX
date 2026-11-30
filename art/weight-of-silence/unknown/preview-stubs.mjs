function onlyInApp() {
    throw new Error('В стенде вызывается фабрика производственной сцены. Режим R3F доступен в приложении.');
}
export { onlyInApp as useFrame, onlyInApp as useEffect, onlyInApp as useMemo, onlyInApp as jsx };
