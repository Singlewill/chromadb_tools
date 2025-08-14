const chromaApi = {
    "login": "/api/v2/auth/identity",
    "listCollections": "/api/v2/tenants/default_tenant/databases/default_database/collections",
    "detailsCollection": "/api/v2/tenants/default_tenant/databases/default_database/collections/{collection_name}",
    "countDocuments": "/api/v2/tenants/default_tenant/databases/default_database/collections/{collection_id}/count",
    "listDocuments": "/api/v2/tenants/default_tenant/databases/default_database/collections/{collection_id}/get",
    "deleteDocuments": "/api/v2/tenants/default_tenant/databases/default_database/collections/{collection_id}/delete"
}

// 全局变量
let isConnected = false;
let currentHost = '';
let currentPort = '';
let currentPage = 1;
let pageSize = 10;
let totalDocuments = 0;
let currentCollectionId = '';

// 全局函数声明
async function deleteDocument(documentId) {
    if (!isConnected || !currentCollectionId) {
        showMessage('Please connect to database and select collection first', 'error');
        return;
    }

    if (!confirm(`Are you sure to delete document ID: ${documentId}?`)) {
        return;
    }

    try {
        showMessage('Deleting document...', 'info');
        
        const deleteUrl = chromaApi.deleteDocuments.replace('{collection_id}', currentCollectionId);
        const response = await fetch(`http://${currentHost}:${currentPort}${deleteUrl}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                "ids": [documentId]
            })
        });

        if (response.ok) {
            showMessage('Document deleted successfully!', 'success');
            
            // 重新加载集合详情和当前页面数据
            await loadCollectionDetails(document.getElementById('collection').value);
            await executeQuery();
        } else {
            const errorData = await response.text();
            throw new Error(errorData);
        }
    } catch (error) {
        console.error('Delete document error:', error);
        showMessage('Failed to delete document: ' + error.message, 'error');
    }
}

async function goToPage(page) {
    if (page < 1 || page > Math.ceil(totalDocuments / pageSize)) {
        return;
    }
    
    currentPage = page;
    await executeQuery();
}

// Execute query - 移到全局作用域
async function executeQuery() {
    if (!isConnected) {
        showMessage('Please connect to ChromaDB first', 'error');
        return;
    }

    const collection = document.getElementById('collection').selectedOptions[0];

    if (!collection) {
        showMessage('Please select a collection', 'error');
        return;
    }

    try {
        showMessage('Loading documents...', 'info');
        let endpoint = `http://${currentHost}:${currentPort}${chromaApi.listDocuments.replace('{collection_id}', collection.id)}`;
        let requestBody = {
            "include": [
                "embeddings", "documents", "metadatas", "distances"
            ],
            "offset": (currentPage - 1) * pageSize,
            "limit": pageSize
        };

        const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(requestBody)
        });

        if (response.ok) {
            const data = await response.json();
            displayResults(data);
            displayPagination();
        } else {
            const errorData = await response.text();
            showMessage(`Query failed: ${errorData}`, 'error');
        }
    } catch (error) {
        showMessage('Error executing query: ' + error.message, 'error');
    }
}

// Load collection details - 移到全局作用域
async function loadCollectionDetails(collectionName) {
    try {
        const detailsUrl = chromaApi.detailsCollection.replace('{collection_name}', collectionName);
        const response = await fetch(`http://${currentHost}:${currentPort}${detailsUrl}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json'
            }
        });

        if (response.ok) {
            const details = await response.json();
            
            // 保存collection ID用于删除操作
            currentCollectionId = details.id;
            
            // 重置分页状态
            currentPage = 1;
            
            // Get document count using countDocuments API
            const countUrl = chromaApi.countDocuments.replace('{collection_id}', details.id);
            const countResponse = await fetch(`http://${currentHost}:${currentPort}${countUrl}`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json'
                }
            });

            if (countResponse.ok) {
                const countData = await countResponse.json();
                details.documentCount = countData || 0;
                totalDocuments = details.documentCount;
            } else {
                details.documentCount = 0;
                totalDocuments = 0;
            }

            displayCollectionInfo(details);
        } else {
            throw new Error('Failed to load collection details');
        }
    } catch (error) {
        console.error('Error loading collection details:', error);
        document.getElementById('collectionInfo').innerHTML = `<p class="message error">Error loading collection details: ${error.message}</p>`;
    }
}

// Display collection info - 移到全局作用域
function displayCollectionInfo(details) {
    let html = '';
    
    // Collection dimension
    html += `
        <div class="info-item">
            <div class="info-label">Collection Dimension</div>
            <div class="info-value">${details.dimension || 'N/A'}</div>
        </div>
    `;

    // Collection ID
    html += `
        <div class="info-item">
            <div class="info-label">Collection ID</div>
            <div class="info-value">${details.id || 'N/A'}</div>
        </div>
    `;
    // Document count
    html += `
        <div class="info-item">
            <div class="info-label">Document Count</div>
            <div class="info-value">${details.documentCount || 0} documents</div>
        </div>
    `;

    // Collection metadata
    if (details.metadata) {
        html += `
            <div class="info-item">
                <div class="info-label">Metadata</div>
                <div class="info-value">
                    <pre>${JSON.stringify(details.metadata, null, 2)}</pre>
                </div>
            </div>
        `;
    }

    document.getElementById('collectionInfo').innerHTML = html;
}

// Display results - 移到全局作用域
function displayResults(data) {
    if (!data || !data.ids || data.ids.length === 0) {
        showMessage('No results found', 'info');
        return;
    }

    let html = '<ul class="results-list">';
    for (let i = 0; i < data.ids.length; i++) {
        html += `
            <li class="result-item">
                <div class="result-header">
                    <span class="result-number">#${(currentPage - 1) * pageSize + i + 1}</span>
                    <span class="result-id">ID: ${data.ids[i]}</span>
                    ${data.distances ? `<span class="result-distance">Distance: ${data.distances[i].toFixed(4)}</span>` : ''}
                    <button class="delete-btn" data-document-id="${data.ids[i]}" title="Delete this document">Delete</button>
                </div>
                <div class="result-content">
                    ${data.documents ? `<div class="result-document">${data.documents[i]}</div>` : ''}
                    ${data.metadatas ? `<div class="result-metadata"><pre>${JSON.stringify(data.metadatas[i], null, 2)}</pre></div>` : ''}
                </div>
            </li>
        `;
    }
    html += '</ul>';
    
    const resultsDiv = document.getElementById('results');
    resultsDiv.innerHTML = html;
    
    // 为所有删除按钮添加事件监听器
    const deleteButtons = resultsDiv.querySelectorAll('.delete-btn');
    deleteButtons.forEach(button => {
        button.addEventListener('click', function() {
            const documentId = this.getAttribute('data-document-id');
            deleteDocument(documentId);
        });
    });
}

// Display pagination - 移到全局作用域
function displayPagination() {
    if (totalDocuments <= pageSize) {
        return; // 如果总文档数小于等于页面大小，不显示分页
    }

    const totalPages = Math.ceil(totalDocuments / pageSize);
    let paginationHtml = '<div class="pagination">';
    
    // 首页按钮
    if (currentPage > 1) {
        paginationHtml += `<button class="page-btn" data-page="1">First</button>`;
    }
    
    // 页码按钮
    const startPage = Math.max(1, currentPage - 2);
    const endPage = Math.min(totalPages, currentPage + 2);
    
    if (startPage > 1) {
        if (startPage > 2) {
            paginationHtml += '<span class="page-ellipsis">...</span>';
        }
    }
    
    for (let i = startPage; i <= endPage; i++) {
        if (i === currentPage) {
            paginationHtml += `<button class="page-btn current">${i}</button>`;
        } else {
            paginationHtml += `<button class="page-btn" data-page="${i}">${i}</button>`;
        }
    }
    
    if (endPage < totalPages) {
        if (endPage < totalPages - 1) {
            paginationHtml += '<span class="page-ellipsis">...</span>';
        }
    }
    
    // 末页按钮
    if (currentPage < totalPages) {
        paginationHtml += `<button class="page-btn" data-page="${totalPages}">Last</button>`;
    }
    
    paginationHtml += '</div>';
    
    // 在结果下方添加分页控件
    const paginationDiv = document.createElement('div');
    paginationDiv.innerHTML = paginationHtml;
    
    // 为所有分页按钮添加事件监听器
    const pageButtons = paginationDiv.querySelectorAll('.page-btn[data-page]');
    pageButtons.forEach(button => {
        button.addEventListener('click', function() {
            const page = parseInt(this.getAttribute('data-page'));
            goToPage(page);
        });
    });
    
    document.getElementById('results').appendChild(paginationDiv);
}

// Show message - 移到全局作用域
function showMessage(message, type) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${type}`;
    messageDiv.textContent = message;
    
    const resultsDiv = document.getElementById('results');
    resultsDiv.innerHTML = '';
    resultsDiv.appendChild(messageDiv);

    if (type === 'info') {
        setTimeout(() => {
            if (resultsDiv.contains(messageDiv)) {
                messageDiv.remove();
            }
        }, 3000);
    }
}

document.addEventListener('DOMContentLoaded', function() {
    const connectBtn = document.getElementById('connectBtn');
    const hostInput = document.getElementById('host');
    const portInput = document.getElementById('port');
    const collectionSelect = document.getElementById('collection');
    const resultsDiv = document.getElementById('results');
    const collectionInfoDiv = document.getElementById('collectionInfo');
    
    // Load saved connection settings
    chrome.storage.local.get(['host', 'port', 'isConnected'], function(result) {
        if (result.host) hostInput.value = result.host;
        if (result.port) portInput.value = result.port;
        isConnected = result.isConnected || false;
        if (isConnected) {
            currentHost = result.host;
            currentPort = result.port;
        }
        updateConnectionStatus();
    });

    function updateConnectionStatus() {
        connectBtn.textContent = isConnected ? 'Disconnect' : 'Connect';
        connectBtn.className = isConnected ? 'connected' : '';
        collectionSelect.disabled = !isConnected;
    }

    // Load available collections
    async function loadCollections() {
        try {
            showMessage('Loading collections...', 'info');
            const response = await fetch(`http://${currentHost}:${currentPort}${chromaApi.listCollections}`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json'
                }
            });

            if (response.ok) {
                const data = await response.json();
                collectionSelect.innerHTML = '<option value="" id="">Select a collection...</option>';
                
                if (data && Array.isArray(data)) {
                    // Sort collections alphabetically
                    data.sort((a, b) => a.name.localeCompare(b.name));
                    
                    for (const collection of data) {
                        const option = document.createElement('option');
                        option.value = collection.name;
                        option.id = collection.id;
                        
                        // Get collection details
                        try {
                            const detailsUrl = chromaApi.detailsCollection.replace('{collection_name}', collection.name);
                            const detailsResponse = await fetch(`http://${currentHost}:${currentPort}${detailsUrl}`, {
                                method: 'GET',
                                headers: {
                                    'Content-Type': 'application/json'
                                },
                            });
                            
                            if (detailsResponse.ok) {
                                const details = await detailsResponse.json();
                                const count = details.ids ? details.ids.length : 0;
                                option.textContent = `${collection.name} (${count} items)`;
                            } else {
                                option.textContent = collection.name;
                            }
                        } catch (error) {
                            option.textContent = collection.name;
                        }
                        
                        collectionSelect.appendChild(option);
                    }
                    showMessage('Collections loaded successfully', 'success');
                } else {
                    showMessage('No collections found', 'info');
                }
            } else {
                const errorData = await response.text();
                throw new Error(errorData);
            }
        } catch (error) {
            console.error('Error loading collections:', error);
            showMessage('Error loading collections: ' + error.message, 'error');
        }
    }

    // Connect to ChromaDB
    connectBtn.addEventListener('click', async function() {
        if (isConnected) {
            // Disconnect logic
            isConnected = false;
            currentHost = '';
            currentPort = '';
            chrome.storage.local.set({ isConnected: false });
            collectionSelect.innerHTML = '<option value="">Select a collection...</option>';
            resultsDiv.innerHTML = '';
            collectionInfoDiv.innerHTML = '<p class="info-message">Select a collection to view details</p>';
            updateConnectionStatus();
            showMessage('Disconnected from ChromaDB', 'info');
            return;
        }

        const host = hostInput.value || 'localhost';
        const port = portInput.value || '8021';

        // Save connection settings
        chrome.storage.local.set({
            host: host,
            port: port
        });

        try {
            showMessage('Connecting to ChromaDB...', 'info');
            isConnected = true;
            currentHost = host;
            currentPort = port;
            chrome.storage.local.set({ isConnected: true });
            updateConnectionStatus();
            showMessage('Successfully connected to ChromaDB!', 'success');
            // Load collections after successful connection
            await loadCollections();
        } catch (error) {
            console.error('Connection error:', error);
            showMessage('Error connecting to ChromaDB: ' + error.message, 'error');
        }
    });

    // Handle collection selection
    collectionSelect.addEventListener('change', async function() {
        if (this.value) {
            // Load collection details
            await loadCollectionDetails(this.value);
            // Automatically load items when collection is selected
            await executeQuery();
        } else {
            collectionInfoDiv.innerHTML = '<p class="info-message">Select a collection to view details</p>';
            resultsDiv.innerHTML = '';
        }
    });
}); 